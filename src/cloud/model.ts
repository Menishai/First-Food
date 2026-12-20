/**
 * Cloud representation of a baby profile and the rules for merging two copies.
 *
 * Pure functions only (no Firebase), so they can be unit-tested and reused if
 * the backend ever changes. One Firestore document holds one baby profile.
 *
 * What syncs: the baby's details, every taste (without photos), allergen
 * acknowledgements, custom foods (without images), supplement check-offs and
 * deletions. What stays on the device: photos, the avatar and reminder settings.
 */
import type {
  AllergenGroup,
  AllergyRisk,
  Attempt,
  EatingSkillId,
  FeedingStyle,
  MilestoneEntry,
  Profile,
  SupplementDay,
  TextureMilestoneId,
} from '../types';
import { initialFoods } from '../data';
import { generateId, mergeIntroducedPrior, sanitizeImportedProfile, TOMBSTONE_MAX_AGE_MS } from '../utils/security';

export const CLOUD_SCHEMA_VERSION = 1 as const;
/** Firestore's limit is 1 MiB per document; stay well below it. */
export const MAX_CLOUD_PROFILE_CHARS = 900_000;
export const DEFAULT_PROFILE_NAMES = ['התינוק/ת', 'התינוק', 'התינוקת', ''];

export type CloudAttempt = Omit<Attempt, 'photo'>;

export interface CloudFoodLog {
  ack?: true;
  /** Parent marked food as already eaten before using the app; merged LWW via `priorAt`. */
  prior?: true;
  priorAt?: number;
  attempts: CloudAttempt[];
}

export interface CloudCustomFood {
  id: string;
  name: string;
  icon: string;
  category: string;
  isAllergen: boolean;
  allergenGroup?: AllergenGroup;
  recommendedPhase?: number;
  servingSuggestion?: string;
  updatedAt?: number;
}

export interface CloudProfile {
  v: typeof CLOUD_SCHEMA_VERSION;
  id: string;
  /** Profile was deleted on some device; the document stays as a tombstone. */
  deleted?: true;
  deletedAt?: number;
  name?: string;
  birthDate?: string;
  sex?: 'boy' | 'girl';
  gestationalWeeks?: number;
  earlyIronPrescribed?: boolean;
  allergyRisk?: AllergyRisk;
  allergyRiskDoctorApproved?: boolean;
  supplementsHidden?: boolean;
  feedingStyle?: FeedingStyle;
  metaUpdatedAt?: number;
  supplementLog?: Record<string, SupplementDay>;
  textureMilestones?: Partial<Record<TextureMilestoneId, MilestoneEntry>>;
  eatingSkills?: Partial<Record<EatingSkillId, MilestoneEntry>>;
  foods?: Record<string, CloudFoodLog>;
  customFoods?: CloudCustomFood[];
  deletedAttempts?: Record<string, number>;
  deletedFoods?: Record<string, number>;
}

// ---------------------------------------------------------------------------
// Helpers

/** JSON with sorted keys and no undefined values: equal data → equal string. */
export const stableStringify = (value: unknown): string => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(v => (v === undefined ? 'null' : stableStringify(v))).join(',')}]`;
  const entries = Object.keys(value as Record<string, unknown>)
    .filter(k => (value as Record<string, unknown>)[k] !== undefined)
    .sort()
    .map(k => `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`);
  return `{${entries.join(',')}}`;
};

export const sameCloudProfile = (a: CloudProfile, b: CloudProfile): boolean =>
  stableStringify(a) === stableStringify(b);

const compact = <T extends object>(obj: T): T =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;

const byDateDescThenId = (a: CloudAttempt, b: CloudAttempt) =>
  b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? '') || a.id.localeCompare(b.id);

const isCustomFoodId = (id: string) => id.startsWith('custom-');

/** Picks the newer of two versions; on a tie, a fixed rule so every device picks the same one. */
const newer = <T>(a: T, b: T, stampA: number | undefined, stampB: number | undefined): T => {
  const ta = stampA ?? 0;
  const tb = stampB ?? 0;
  if (ta !== tb) return ta > tb ? a : b;
  return stableStringify(a) >= stableStringify(b) ? a : b;
};

/**
 * Merges profile metadata with LWW on `metaUpdatedAt`. On a timestamp tie (for example when
 * an older app version reads and re-uploads a profile without recognizing newer schema fields),
 * merges field-by-field so defined fields are preserved commutatively instead of dropped.
 */
const newerMeta = <T extends Record<string, unknown>>(
  a: T,
  b: T,
  stampA: number | undefined,
  stampB: number | undefined
): T => {
  const ta = stampA ?? 0;
  const tb = stampB ?? 0;
  if (ta !== tb) return ta > tb ? a : b;
  const out: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const va = a[k];
    const vb = b[k];
    out[k] =
      va === undefined
        ? vb
        : vb === undefined
          ? va
          : stableStringify(va) >= stableStringify(vb)
            ? va
            : vb;
  }
  return out as T;
};

const mergeTombstones = (
  a: Record<string, number> | undefined,
  b: Record<string, number> | undefined,
  now: number
): Record<string, number> | undefined => {
  const out: Record<string, number> = {};
  for (const source of [a, b]) {
    for (const [id, ts] of Object.entries(source ?? {})) {
      if (now - ts >= TOMBSTONE_MAX_AGE_MS) continue;
      out[id] = Math.max(out[id] ?? 0, ts);
    }
  }
  return Object.keys(out).length ? out : undefined;
};

// ---------------------------------------------------------------------------
// Profile <-> cloud document

export const toCloudProfile = (profile: Profile): CloudProfile => {
  const foods: Record<string, CloudFoodLog> = {};
  const customFoods: CloudCustomFood[] = [];

  for (const food of profile.foods) {
    const attempts = food.attempts
      .map(({ photo: _photo, ...rest }) => compact(rest) as CloudAttempt)
      .sort(byDateDescThenId);
    const hasPrior = food.introducedPrior === true || food.introducedPriorAt !== undefined;
    if (attempts.length > 0 || food.allergenWarningAcknowledged || hasPrior) {
      foods[food.id] = compact({
        ack: food.allergenWarningAcknowledged ? (true as const) : undefined,
        prior: food.introducedPrior ? (true as const) : undefined,
        priorAt: food.introducedPriorAt,
        attempts,
      });
    }
    if (isCustomFoodId(food.id)) {
      customFoods.push(
        compact({
          id: food.id,
          name: food.name,
          icon: food.icon,
          category: food.category,
          isAllergen: food.isAllergen,
          allergenGroup: food.isAllergen ? food.allergenGroup : undefined,
          recommendedPhase: food.recommendedPhase,
          servingSuggestion: food.servingSuggestion,
          updatedAt: food.updatedAt,
        })
      );
    }
  }
  customFoods.sort((a, b) => a.id.localeCompare(b.id));

  return compact({
    v: CLOUD_SCHEMA_VERSION,
    id: profile.id,
    name: profile.name,
    birthDate: profile.birthDate,
    sex: profile.sex,
    gestationalWeeks: profile.gestationalWeeks,
    earlyIronPrescribed: profile.earlyIronPrescribed || undefined,
    allergyRisk: profile.allergyRisk,
    allergyRiskDoctorApproved: profile.allergyRiskDoctorApproved || undefined,
    supplementsHidden: profile.supplementsHidden || undefined,
    feedingStyle: profile.feedingStyle,
    metaUpdatedAt: profile.metaUpdatedAt,
    supplementLog: profile.supplementLog && Object.keys(profile.supplementLog).length ? profile.supplementLog : undefined,
    textureMilestones:
      profile.textureMilestones && Object.keys(profile.textureMilestones).length ? profile.textureMilestones : undefined,
    eatingSkills: profile.eatingSkills && Object.keys(profile.eatingSkills).length ? profile.eatingSkills : undefined,
    foods: Object.keys(foods).length ? foods : undefined,
    customFoods: customFoods.length ? customFoods : undefined,
    deletedAttempts: profile.deletedAttempts,
    deletedFoods: profile.deletedFoods,
  });
};

/**
 * Builds a local profile from a cloud document. Device-only data (photos, the
 * avatar, custom food images, reminders) is carried over from `local` and/or
 * the dedicated IndexedDB `photos` store (`photoLookup`).
 */
export const fromCloudProfile = (
  cloud: CloudProfile,
  local?: Profile,
  photoLookup?: ReadonlyMap<string, string>
): Profile => {
  const localAttempts = new Map<string, Attempt>();
  const localFoods = new Map(local?.foods.map(f => [f.id, f]) ?? []);
  for (const food of local?.foods ?? []) for (const a of food.attempts) localAttempts.set(a.id, a);

  // Documents from the server are untrusted: tolerate any shape here; the sanitiser below has the final say.
  const isRecord = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const foodsMap: Record<string, CloudFoodLog> = isRecord(cloud.foods) ? (cloud.foods as Record<string, CloudFoodLog>) : {};
  const customList = Array.isArray(cloud.customFoods)
    ? cloud.customFoods.filter(cf => isRecord(cf) && typeof cf.id === 'string')
    : [];

  const withPhotos = (attempts: unknown): Attempt[] =>
    (Array.isArray(attempts) ? attempts : []).filter(isRecord).map(a => {
      const photo =
        typeof a.id === 'string'
          ? (localAttempts.get(a.id)?.photo ?? photoLookup?.get(a.id))
          : undefined;
      return (photo ? { ...a, photo } : { ...a }) as unknown as Attempt;
    });

  const rawFoods: Record<string, unknown>[] = [];
  for (const [id, log] of Object.entries(foodsMap)) {
    if (isCustomFoodId(id) || !isRecord(log)) continue;
    rawFoods.push({
      id,
      attempts: withPhotos(log.attempts),
      allergenWarningAcknowledged: log.ack === true,
      ...(log.prior === true ? { introducedPrior: true } : {}),
      ...(typeof log.priorAt === 'number' ? { introducedPriorAt: log.priorAt } : {}),
    });
  }
  for (const cf of customList) {
    const log = isRecord(foodsMap[cf.id]) ? foodsMap[cf.id] : undefined;
    rawFoods.push({
      ...cf,
      image: localFoods.get(cf.id)?.image,
      attempts: withPhotos(log?.attempts),
      allergenWarningAcknowledged: log?.ack === true,
      ...(log?.prior === true ? { introducedPrior: true } : {}),
      ...(typeof log?.priorAt === 'number' ? { introducedPriorAt: log.priorAt } : {}),
    });
  }

  const raw = {
    id: cloud.id,
    name: cloud.name || local?.name || 'התינוק/ת',
    birthDate: cloud.birthDate,
    sex: cloud.sex,
    gestationalWeeks: cloud.gestationalWeeks,
    earlyIronPrescribed: cloud.earlyIronPrescribed,
    allergyRisk: cloud.allergyRisk,
    allergyRiskDoctorApproved: cloud.allergyRiskDoctorApproved,
    supplementsHidden: cloud.supplementsHidden,
    feedingStyle: cloud.feedingStyle,
    supplementLog: cloud.supplementLog,
    textureMilestones: cloud.textureMilestones,
    eatingSkills: cloud.eatingSkills,
    metaUpdatedAt: cloud.metaUpdatedAt,
    deletedAttempts: cloud.deletedAttempts,
    deletedFoods: cloud.deletedFoods,
    avatar: local?.avatar,
    reminderEnabled: local?.reminderEnabled,
    reminderTime: local?.reminderTime,
    reminderType: local?.reminderType,
    notificationPrefs: local?.notificationPrefs,
    foods: rawFoods,
  };
  const sanitized = sanitizeImportedProfile(raw, initialFoods);
  if (!sanitized) {
    // Only possible if the name is empty after trimming; fall back to an empty profile.
    return { id: cloud.id, name: 'התינוק/ת', foods: initialFoods.map(f => ({ ...f, attempts: [] })) };
  }
  return { ...sanitized, id: cloud.id };
};

/** Validates and canonicalises a document read from Firestore. Returns null if unusable. */
export const parseCloudProfile = (raw: unknown, docId: string): CloudProfile | null => {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.v !== CLOUD_SCHEMA_VERSION || obj.id !== docId) return null;
  if (obj.deleted === true) {
    const deletedAt = typeof obj.deletedAt === 'number' && Number.isFinite(obj.deletedAt) ? obj.deletedAt : 0;
    return { v: CLOUD_SCHEMA_VERSION, id: docId, deleted: true, deletedAt };
  }
  return toCloudProfile(fromCloudProfile(obj as unknown as CloudProfile));
};

export const profileTombstone = (id: string, deletedAt = Date.now()): CloudProfile => ({
  v: CLOUD_SCHEMA_VERSION,
  id,
  deleted: true,
  deletedAt,
});

// ---------------------------------------------------------------------------
// Merge

/**
 * Merges two copies of the same profile. The result is the same whichever
 * order the copies are given in, so devices converge.
 *
 * - Deleting a profile wins over edits.
 * - Baby details: the copy changed last wins.
 * - Tastes: combined by id; for the same taste the newer edit wins; a deletion
 *   removes a taste unless it was edited again afterwards.
 * - Allergen warnings read on any device stay read.
 * - Supplement days: the newer tick or un-tick wins.
 */
export const mergeCloudProfiles = (a: CloudProfile, b: CloudProfile, now = Date.now()): CloudProfile => {
  if (a.deleted || b.deleted) {
    return profileTombstone(a.id, Math.max(a.deleted ? a.deletedAt ?? 0 : 0, b.deleted ? b.deletedAt ?? 0 : 0));
  }

  const metaOf = (p: CloudProfile) =>
    compact({
      name: p.name,
      birthDate: p.birthDate,
      sex: p.sex,
      gestationalWeeks: p.gestationalWeeks,
      earlyIronPrescribed: p.earlyIronPrescribed,
      allergyRisk: p.allergyRisk,
      allergyRiskDoctorApproved: p.allergyRiskDoctorApproved,
      supplementsHidden: p.supplementsHidden,
      feedingStyle: p.feedingStyle,
      metaUpdatedAt: p.metaUpdatedAt,
    });
  const meta = newerMeta(metaOf(a), metaOf(b), a.metaUpdatedAt, b.metaUpdatedAt);

  // Texture milestones & self-feeding skills: LWW per key (commutative & supports un-ticking).
  const mergeMilestoneRecord = <T extends string>(
    ra?: Partial<Record<T, MilestoneEntry>>,
    rb?: Partial<Record<T, MilestoneEntry>>
  ): Partial<Record<T, MilestoneEntry>> | undefined => {
    const out: Partial<Record<T, MilestoneEntry>> = {};
    const keys = new Set([...Object.keys(ra ?? {}), ...Object.keys(rb ?? {})] as T[]);
    for (const key of keys) {
      const ea = ra?.[key];
      const eb = rb?.[key];
      if (!ea || !eb) {
        out[key] = (ea ?? eb) as MilestoneEntry;
        continue;
      }
      if (ea.at !== eb.at) {
        out[key] = ea.at > eb.at ? ea : eb;
      } else {
        out[key] = { achieved: ea.achieved || eb.achieved, at: ea.at };
      }
    }
    return Object.keys(out).length ? out : undefined;
  };
  const textureMilestones = mergeMilestoneRecord(a.textureMilestones, b.textureMilestones);
  const eatingSkills = mergeMilestoneRecord(a.eatingSkills, b.eatingSkills);

  // Supplements, day by day with per-supplement LWW (vitaminDAt / ironAt) and legacy `at` fallback.
  const supplementLog: Record<string, SupplementDay> = {};
  const days = new Set([...Object.keys(a.supplementLog ?? {}), ...Object.keys(b.supplementLog ?? {})]);
  for (const day of days) {
    const da = a.supplementLog?.[day];
    const db = b.supplementLog?.[day];
    if (!da || !db) {
      supplementLog[day] = (da ?? db) as SupplementDay;
      continue;
    }

    const aHasPerKey = da.vitaminDAt !== undefined || da.ironAt !== undefined;
    const bHasPerKey = db.vitaminDAt !== undefined || db.ironAt !== undefined;

    if (!aHasPerKey && !bHasPerKey) {
      // Legacy day-level fallback (both entries predate per-supplement timestamps)
      const ta = da.at ?? 0;
      const tb = db.at ?? 0;
      supplementLog[day] =
        ta === tb
          ? compact({
              vitaminD: da.vitaminD || db.vitaminD || undefined,
              iron: da.iron || db.iron || undefined,
              at: da.at,
            })
          : ta > tb
            ? da
            : db;
      continue;
    }

    const mergeKey = (
      valA: boolean | undefined,
      keyAtA: number | undefined,
      legacyAtA: number | undefined,
      hasPerKeyA: boolean,
      valB: boolean | undefined,
      keyAtB: number | undefined,
      legacyAtB: number | undefined,
      hasPerKeyB: boolean
    ): { val?: boolean; keyAt?: number } => {
      // Mixed-version protection: if one side is an older app (no per-key timestamps) and
      // didn't actually change this supplement's boolean value, preserve the newer app's exact clock.
      if (Boolean(valA) === Boolean(valB)) {
        if (keyAtA !== undefined && !hasPerKeyB) return { val: valA || undefined, keyAt: keyAtA };
        if (keyAtB !== undefined && !hasPerKeyA) return { val: valB || undefined, keyAt: keyAtB };
      }
      const effA = keyAtA ?? (hasPerKeyA ? 0 : legacyAtA ?? 0);
      const effB = keyAtB ?? (hasPerKeyB ? 0 : legacyAtB ?? 0);
      if (effA !== effB) {
        return effA > effB
          ? { val: valA || undefined, keyAt: keyAtA ?? (effA || undefined) }
          : { val: valB || undefined, keyAt: keyAtB ?? (effB || undefined) };
      }
      const winnerVal = Boolean(valA || valB) || undefined;
      const winnerAt = keyAtA ?? keyAtB ?? (effA || undefined);
      return { val: winnerVal, keyAt: winnerAt };
    };

    const vitD = mergeKey(
      da.vitaminD,
      da.vitaminDAt,
      da.at,
      aHasPerKey,
      db.vitaminD,
      db.vitaminDAt,
      db.at,
      bHasPerKey
    );
    const iron = mergeKey(
      da.iron,
      da.ironAt,
      da.at,
      aHasPerKey,
      db.iron,
      db.ironAt,
      db.at,
      bHasPerKey
    );
    const maxAt = Math.max(da.at ?? 0, db.at ?? 0, vitD.keyAt ?? 0, iron.keyAt ?? 0);
    supplementLog[day] = compact({
      vitaminD: vitD.val,
      iron: iron.val,
      vitaminDAt: vitD.keyAt,
      ironAt: iron.keyAt,
      at: maxAt > 0 ? maxAt : undefined,
    });
  }

  const deletedAttempts = mergeTombstones(a.deletedAttempts, b.deletedAttempts, now);
  const deletedFoods = mergeTombstones(a.deletedFoods, b.deletedFoods, now);

  // Custom foods.
  const customById = new Map<string, CloudCustomFood>();
  for (const cf of [...(a.customFoods ?? []), ...(b.customFoods ?? [])]) {
    const existing = customById.get(cf.id);
    customById.set(cf.id, existing ? newer(existing, cf, existing.updatedAt, cf.updatedAt) : cf);
  }
  const removedCustom = new Set<string>();
  for (const [id, cf] of customById) {
    if ((deletedFoods?.[id] ?? 0) >= (cf.updatedAt ?? 0) && deletedFoods?.[id] !== undefined) {
      customById.delete(id);
      removedCustom.add(id);
    }
  }
  // A log for a custom food whose definition is gone on both sides is dropped too.
  for (const id of Object.keys(deletedFoods ?? {})) if (!customById.has(id)) removedCustom.add(id);

  // Tastes.
  const foods: Record<string, CloudFoodLog> = {};
  const foodIds = new Set([...Object.keys(a.foods ?? {}), ...Object.keys(b.foods ?? {})]);
  for (const foodId of foodIds) {
    if (removedCustom.has(foodId)) continue;
    const la = a.foods?.[foodId];
    const lb = b.foods?.[foodId];
    const byId = new Map<string, CloudAttempt>();
    for (const attempt of [...(la?.attempts ?? []), ...(lb?.attempts ?? [])]) {
      const existing = byId.get(attempt.id);
      byId.set(attempt.id, existing ? newer(existing, attempt, existing.updatedAt, attempt.updatedAt) : attempt);
    }
    const attempts = [...byId.values()]
      .filter(att => {
        const deletedAt = deletedAttempts?.[att.id];
        return deletedAt === undefined || (att.updatedAt ?? 0) > deletedAt;
      })
      .sort(byDateDescThenId);
    const ack = la?.ack || lb?.ack ? (true as const) : undefined;
    const mergedPrior = mergeIntroducedPrior(la?.prior, la?.priorAt, lb?.prior, lb?.priorAt);
    const prior = mergedPrior.introducedPrior ? (true as const) : undefined;
    const priorAt = mergedPrior.introducedPriorAt;
    if (attempts.length > 0 || ack || prior || priorAt !== undefined) {
      foods[foodId] = compact({ ack, prior, priorAt, attempts });
    }
  }

  const customFoods = [...customById.values()].sort((x, y) => x.id.localeCompare(y.id));

  return compact({
    v: CLOUD_SCHEMA_VERSION,
    id: a.id,
    ...meta,
    supplementLog: Object.keys(supplementLog).length ? supplementLog : undefined,
    textureMilestones,
    eatingSkills,
    foods: Object.keys(foods).length ? foods : undefined,
    customFoods: customFoods.length ? customFoods : undefined,
    deletedAttempts,
    deletedFoods,
  });
};

// ---------------------------------------------------------------------------
// First sign-in on a device

const normaliseName = (name: string | undefined) => (name ?? '').trim().toLowerCase();
const isDefaultName = (name: string | undefined) => DEFAULT_PROFILE_NAMES.includes((name ?? '').trim());

/** A profile nobody has used yet: default name, no birth date, nothing logged. */
export const isUntouchedProfile = (p: Profile): boolean =>
  isDefaultName(p.name) &&
  !p.birthDate &&
  p.foods.every(f => f.attempts.length === 0 && !f.introducedPrior && !isCustomFoodId(f.id));

/** Same baby? Same name, or one side never got a real name. */
export const namesCompatible = (a: string | undefined, b: string | undefined): boolean =>
  normaliseName(a) === normaliseName(b) || isDefaultName(a) || isDefaultName(b);

export interface FirstLinkPlan {
  profiles: Profile[];
  /** Local profile ids that were given a new id to avoid clashing with a different baby. */
  renamed: Record<string, string>;
  /** Untouched placeholder profiles that were dropped because the account already has babies. */
  dropped: string[];
}

/**
 * Combines this device's profiles with the account's the first time the device
 * signs in. Nothing the parent logged is lost: matching babies are merged and a
 * different baby that happens to share an id gets a new id.
 */
export const planFirstLink = (
  local: Profile[],
  cloud: CloudProfile[],
  now = Date.now(),
  photoLookup?: ReadonlyMap<string, string>
): FirstLinkPlan => {
  const live = cloud.filter(c => !c.deleted);
  const cloudById = new Map(cloud.map(c => [c.id, c]));
  const renamed: Record<string, string> = {};
  const dropped: string[] = [];
  const result: Profile[] = [];
  const usedIds = new Set<string>();

  for (const profile of local) {
    if (live.length > 0 && isUntouchedProfile(profile)) {
      dropped.push(profile.id);
      continue;
    }
    const remote = cloudById.get(profile.id);
    if (remote && !remote.deleted && namesCompatible(profile.name, remote.name)) {
      result.push(fromCloudProfile(mergeCloudProfiles(toCloudProfile(profile), remote, now), profile, photoLookup));
      usedIds.add(profile.id);
      continue;
    }
    if (remote) {
      const newId = generateId('profile-');
      renamed[profile.id] = newId;
      result.push({ ...profile, id: newId });
      usedIds.add(newId);
      continue;
    }
    result.push(profile);
    usedIds.add(profile.id);
  }

  for (const remote of live) {
    if (!usedIds.has(remote.id)) result.push(fromCloudProfile(remote, undefined, photoLookup));
  }

  return { profiles: result, renamed, dropped };
};
