import {
  AllergenGroup,
  AllergyRisk,
  Amount,
  Attempt,
  Category,
  EatingSkillId,
  FeedingStyle,
  FoodItem,
  MilestoneEntry,
  NotificationPreferences,
  Preparation,
  Profile,
  Reaction,
  ReactionDetails,
  Status,
  SupplementDay,
  TextureMilestoneId,
} from '../types';
import { VALID_FEEDING_STYLES, VALID_SKILL_IDS, VALID_TEXTURE_IDS } from '../data/milestones';

const VALID_CATEGORIES: readonly Category[] = ['ירקות', 'פירות', 'חלבונים', 'אלרגנים', 'דגנים', 'תיבול'];
const VALID_ALLERGEN_GROUPS: readonly AllergenGroup[] = [
  'peanut', 'egg', 'sesame', 'milk', 'fish', 'gluten', 'soy',
  'almond', 'walnut', 'cashew', 'pistachio', 'hazelnut',
];
const VALID_AMOUNTS: readonly Amount[] = ['טעימה', 'חצי מנה', 'מנה שלמה'];
const VALID_REACTIONS: readonly Reaction[] = ['אהב/ה', 'ניטרלי', 'סירב/ה', 'תגובה אלרגית'];
const VALID_PREPARATIONS: readonly Preparation[] = ['מאודה', 'מבושל', 'טחון', 'מעוך', 'חי', 'אחר'];
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const SAFE_DATA_IMAGE_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB raw input before compression
const MAX_IMPORT_JSON_CHARS = 8 * 1024 * 1024; // 8 MB max backup file
const MAX_DATA_URL_CHARS = 450_000; // ~330 KB decoded

/** Number of eaten exposures needed before a food counts as introduced. */
export const REQUIRED_EXPOSURES = 3;

/**
 * Exposures that count toward introducing a food: the baby actually ate it and
 * no reaction was logged. Refusals do not count, so three refusals never mark a
 * food as introduced.
 */
export const countEatenExposures = (attempts: Attempt[]): number =>
  attempts.filter(a => a.reaction !== 'סירב/ה' && a.reaction !== 'תגובה אלרגית').length;

export const calculateFoodStatusSafe = (attempts: Attempt[], introducedPrior?: boolean): Status => {
  if (attempts.some(a => a.reaction === 'תגובה אלרגית')) return 'רגישות/תגובה';
  if (countEatenExposures(attempts) >= REQUIRED_EXPOSURES || introducedPrior === true) return 'הושלם';
  if (attempts.length > 0) return 'בתהליך';
  return 'נעול';
};

/**
 * Last-Write-Wins merge for `introducedPrior` so un-checking on one device
 * overrides an older check on another device (commutative and idempotent).
 */
export const mergeIntroducedPrior = (
  aPrior: boolean | undefined,
  aAt: number | undefined,
  bPrior: boolean | undefined,
  bAt: number | undefined
): { introducedPrior?: boolean; introducedPriorAt?: number } => {
  const ta = aAt ?? 0;
  const tb = bAt ?? 0;
  if (ta === 0 && tb === 0) {
    return aPrior || bPrior ? { introducedPrior: true } : {};
  }
  if (ta > tb) {
    return { ...(aPrior ? { introducedPrior: true } : {}), introducedPriorAt: ta };
  }
  if (tb > ta) {
    return { ...(bPrior ? { introducedPrior: true } : {}), introducedPriorAt: tb };
  }
  const winner = Boolean(aPrior || bPrior);
  return { ...(winner ? { introducedPrior: true } : {}), introducedPriorAt: ta };
};

/**
 * Merges another device's foods into this device's foods without losing
 * anything: attempts are combined by id (the local copy wins on a clash),
 * custom foods that exist only on the other device are added, and statuses are
 * recalculated.
 */
export const mergeProfileFoods = (local: FoodItem[], incoming: FoodItem[]): FoodItem[] => {
  const incomingById = new Map(incoming.map(f => [f.id, f]));
  const localIds = new Set(local.map(f => f.id));

  const merged = local.map(food => {
    const other = incomingById.get(food.id);
    if (!other) return food;
    const known = new Set(food.attempts.map(a => a.id));
    const added = other.attempts.filter(a => !known.has(a.id));
    const priorChanged = other.introducedPrior !== food.introducedPrior || other.introducedPriorAt !== food.introducedPriorAt;
    if (added.length === 0 && !other.allergenWarningAcknowledged && !priorChanged) return food;
    // Newest first, matching how the app stores attempts.
    const attempts = [...food.attempts, ...added].sort((a, b) => b.date.localeCompare(a.date));
    const priorMerged = mergeIntroducedPrior(
      food.introducedPrior,
      food.introducedPriorAt,
      other.introducedPrior,
      other.introducedPriorAt
    );
    return {
      ...food,
      attempts,
      ...priorMerged,
      ...(priorMerged.introducedPrior ? {} : { introducedPrior: undefined }),
      status: calculateFoodStatusSafe(attempts, priorMerged.introducedPrior),
      allergenWarningAcknowledged: Boolean(food.allergenWarningAcknowledged || other.allergenWarningAcknowledged),
    };
  });

  for (const food of incoming) {
    if (!localIds.has(food.id)) {
      merged.push({ ...food, status: calculateFoodStatusSafe(food.attempts, food.introducedPrior) });
    }
  }
  return merged;
};

export const generateId = (prefix = ''): string => {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}${raw}` : raw;
};

export const escapeHtml = (value: unknown): string => {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

/** Neutralizes Excel/CSV Formula Injection (=, +, -, @, tab, CR). */
export const sanitizeSpreadsheetCell = (value: unknown): string => {
  const str = String(value ?? '').replace(/\0/g, '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
};

/** Strips forbidden Excel worksheet characters (/ \ ? * [ ] :) and limits to 31 chars. */
export const sanitizeSheetName = (name: string, fallback = 'טעימות'): string => {
  const cleaned = String(name ?? '')
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31)
    .trim();
  return cleaned || fallback;
};

export const sanitizeFilename = (name: string, fallback = 'teimali'): string => {
  const cleaned = String(name ?? '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 60)
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
};

export const isSafeImageDataUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  if (value.length > MAX_DATA_URL_CHARS) return false;
  return SAFE_DATA_IMAGE_REGEX.test(value);
};

export const validateImageFile = (file: File): { valid: boolean; error?: string } => {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
    return { valid: false, error: 'ניתן להעלות תמונות בפורמט JPG, PNG או WebP בלבד.' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { valid: false, error: 'התמונה גדולה מדי (מקסימום 15MB).' };
  }
  return { valid: true };
};

export const compressImage = (
  file: File,
  maxDim = 800,
  quality = 0.82,
  maxDataUrlChars = 240_000
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const check = validateImageFile(file);
    if (!check.valid) {
      reject(new Error(check.error || 'קובץ תמונה אינו תקין'));
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context not available'));
          return;
        }

        const cap = Math.min(maxDataUrlChars, MAX_DATA_URL_CHARS);
        let curMaxDim = maxDim;
        let dataUrl = '';

        // Adaptive quality & dimension loop guarantees the image fits under `cap`
        // so it can never be silently dropped during backup/restore.
        for (let step = 0; step < 3; step++) {
          let width = img.width;
          let height = img.height;
          if (width > height) {
            if (width > curMaxDim) {
              height = Math.round((height * curMaxDim) / width);
              width = curMaxDim;
            }
          } else if (height > curMaxDim) {
            width = Math.round((width * curMaxDim) / height);
            height = curMaxDim;
          }
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          const qualities = [quality, Math.max(quality - 0.12, 0.55), 0.48];
          for (const q of qualities) {
            dataUrl = canvas.toDataURL('image/jpeg', q);
            if (dataUrl.length <= cap && isSafeImageDataUrl(dataUrl)) {
              resolve(dataUrl);
              return;
            }
          }
          curMaxDim = Math.max(240, Math.round(curMaxDim * 0.72));
        }

        if (isSafeImageDataUrl(dataUrl)) {
          resolve(dataUrl);
          return;
        }
        reject(new Error('התמונה שנוצרה גדולה מדי לשמירה מקומית'));
      };
      img.onerror = () => reject(new Error('לא ניתן לקרוא את קובץ התמונה'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('שגיאה בקריאת הקובץ'));
    reader.readAsDataURL(file);
  });
};

export const encodeUtf8Base64 = (text: string): string => {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
};

export const decodeUtf8Base64 = (base64: string): string => {
  const binary = atob(base64.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
};

export const openSafeExternalUrl = (url: string): void => {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return;
    }
    window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
  } catch {
    // Ignore invalid URL
  }
};

const safeJsonParse = (jsonText: string): unknown => {
  if (jsonText.length > MAX_IMPORT_JSON_CHARS) {
    throw new Error('File too large');
  }
  return JSON.parse(jsonText, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return undefined;
    }
    return value;
  });
};

const sanitizeAttempt = (raw: unknown): Attempt | null => {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const rawDate = typeof obj.date === 'string' ? obj.date.slice(0, 10) : '';
  if (!ISO_DATE_REGEX.test(rawDate)) return null;

  const amount = VALID_AMOUNTS.includes(obj.amount as Amount) ? (obj.amount as Amount) : 'טעימה';
  const reaction = VALID_REACTIONS.includes(obj.reaction as Reaction) ? (obj.reaction as Reaction) : 'ניטרלי';
  const preparation = VALID_PREPARATIONS.includes(obj.preparation as Preparation)
    ? (obj.preparation as Preparation)
    : undefined;
  const notes = typeof obj.notes === 'string' ? obj.notes.slice(0, 2000) : undefined;
  const photo = isSafeImageDataUrl(obj.photo) ? obj.photo : undefined;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.slice(0, 80) : generateId('att-');
  const time = typeof obj.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(obj.time) ? obj.time : undefined;
  const reactionDetails = sanitizeReactionDetails(obj.reactionDetails);
  const updatedAt = sanitizeTimestamp(obj.updatedAt);

  return {
    id,
    date: rawDate,
    amount,
    reaction,
    ...(preparation ? { preparation } : {}),
    ...(notes ? { notes } : {}),
    ...(photo ? { photo } : {}),
    ...(time ? { time } : {}),
    ...(reactionDetails ? { reactionDetails } : {}),
    ...(updatedAt ? { updatedAt } : {}),
  };
};

/** A plausible ms-since-epoch timestamp (2020 to 2100), or undefined. */
export const sanitizeTimestamp = (raw: unknown): number | undefined =>
  typeof raw === 'number' && Number.isFinite(raw) && raw > 1_577_836_800_000 && raw < 4_102_444_800_000
    ? Math.round(raw)
    : undefined;

/** Tombstones older than this are dropped; every device syncs well within it. */
export const TOMBSTONE_MAX_AGE_MS = 400 * 24 * 60 * 60 * 1000;

/** id → deletion time map, capped and pruned. */
export const sanitizeTombstones = (raw: unknown, now = Date.now()): Record<string, number> | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, number> = {};
  const entries = Object.entries(raw as Record<string, unknown>)
    .map(([id, ts]) => [id.slice(0, 120), sanitizeTimestamp(ts)] as const)
    .filter((e): e is readonly [string, number] => Boolean(e[0]) && e[1] !== undefined && now - e[1] < TOMBSTONE_MAX_AGE_MS)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5000);
  for (const [id, ts] of entries) out[id] = ts;
  return Object.keys(out).length > 0 ? out : undefined;
};

const sanitizeReactionDetails = (raw: unknown): ReactionDetails | undefined => {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const symptoms = Array.isArray(obj.symptoms)
    ? obj.symptoms.filter((s): s is string => typeof s === 'string').map(s => s.slice(0, 80)).slice(0, 20)
    : [];
  const severity =
    obj.severity === 'mild' || obj.severity === 'moderate' || obj.severity === 'severe' ? obj.severity : undefined;
  const onset = typeof obj.onsetMinutes === 'number' && Number.isFinite(obj.onsetMinutes) ? obj.onsetMinutes : undefined;
  const onsetMinutes = onset !== undefined && onset >= 0 && onset <= 72 * 60 ? Math.round(onset) : undefined;
  if (symptoms.length === 0 && !severity && onsetMinutes === undefined) return undefined;
  return { symptoms, ...(severity ? { severity } : {}), ...(onsetMinutes !== undefined ? { onsetMinutes } : {}) };
};

const sanitizeAllergyRisk = (raw: unknown): AllergyRisk | undefined => {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const risk: AllergyRisk = {};
  if (obj.eczema === true) risk.eczema = true;
  if (obj.foodAllergy === true) risk.foodAllergy = true;
  if (obj.familyHistory === true) risk.familyHistory = true;
  return Object.keys(risk).length > 0 ? risk : undefined;
};

const sanitizeSupplementLog = (raw: unknown): Record<string, SupplementDay> | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, SupplementDay> = {};
  // Keep the most recent 400 days at most.
  const entries = Object.entries(raw as Record<string, unknown>)
    .filter(([date]) => ISO_DATE_REGEX.test(date))
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 400);
  for (const [date, value] of entries) {
    if (!value || typeof value !== 'object') continue;
    const v = value as Record<string, unknown>;
    const day: SupplementDay = {};
    if (v.vitaminD === true) day.vitaminD = true;
    if (v.iron === true) day.iron = true;
    const vitaminDAt = sanitizeTimestamp(v.vitaminDAt);
    if (vitaminDAt) day.vitaminDAt = vitaminDAt;
    const ironAt = sanitizeTimestamp(v.ironAt);
    if (ironAt) day.ironAt = ironAt;
    const at = sanitizeTimestamp(v.at);
    if (at) day.at = at;
    if (day.vitaminD || day.iron || day.at || day.vitaminDAt || day.ironAt) out[date] = day;
  }
  return Object.keys(out).length > 0 ? out : undefined;
};

const sanitizeFoodsList = (rawFoods: unknown, initialFoods: FoodItem[]): FoodItem[] => {
  const inputList = Array.isArray(rawFoods) ? rawFoods : [];
  const rawById = new Map<string, Record<string, unknown>>();
  for (const item of inputList) {
    if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).id === 'string') {
      rawById.set((item as Record<string, unknown>).id as string, item as Record<string, unknown>);
    }
  }

  const initialIdSet = new Set(initialFoods.map(f => f.id));

  const mergedInitial: FoodItem[] = initialFoods.map((initialFood) => {
    const existing = rawById.get(initialFood.id);
    if (!existing) return { ...initialFood, attempts: [] };

    const attempts = Array.isArray(existing.attempts)
      ? existing.attempts
          .map(sanitizeAttempt)
          .filter((a): a is Attempt => a !== null)
          .sort((a, b) => b.date.localeCompare(a.date))
      : [];

    const introducedPrior = existing.introducedPrior === true ? true : undefined;
    const introducedPriorAt = sanitizeTimestamp(existing.introducedPriorAt);
    const status = calculateFoodStatusSafe(attempts, introducedPrior);
    const allergenWarningAcknowledged = Boolean(existing.allergenWarningAcknowledged);

    return {
      ...initialFood,
      attempts,
      status,
      allergenWarningAcknowledged,
      ...(introducedPrior ? { introducedPrior } : {}),
      ...(introducedPriorAt !== undefined ? { introducedPriorAt } : {}),
    };
  });

  const customFoods: FoodItem[] = [];
  for (const item of inputList) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    if (!id || initialIdSet.has(id)) continue;

    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
    if (!name) continue;

    const category = VALID_CATEGORIES.includes(obj.category as Category) ? (obj.category as Category) : 'ירקות';
    const icon = typeof obj.icon === 'string' && obj.icon.trim() ? obj.icon.trim().slice(0, 8) : '🍽️';
    const isAllergen = typeof obj.isAllergen === 'boolean' ? obj.isAllergen : category === 'אלרגנים';
    const allergenGroup =
      isAllergen && VALID_ALLERGEN_GROUPS.includes(obj.allergenGroup as AllergenGroup)
        ? (obj.allergenGroup as AllergenGroup)
        : undefined;
    const recommendedPhase =
      obj.recommendedPhase === 1 || obj.recommendedPhase === 2 || obj.recommendedPhase === 3
        ? obj.recommendedPhase
        : 1;
    const servingSuggestion =
      typeof obj.servingSuggestion === 'string' ? obj.servingSuggestion.trim().slice(0, 500) : undefined;
    const image = isSafeImageDataUrl(obj.image) ? obj.image : undefined;
    const updatedAt = sanitizeTimestamp(obj.updatedAt);
    const attempts = Array.isArray(obj.attempts)
      ? obj.attempts
          .map(sanitizeAttempt)
          .filter((a): a is Attempt => a !== null)
          .sort((a, b) => b.date.localeCompare(a.date))
      : [];

    const introducedPrior = obj.introducedPrior === true ? true : undefined;
    const introducedPriorAt = sanitizeTimestamp(obj.introducedPriorAt);
    customFoods.push({
      id: id.startsWith('custom-') ? id.slice(0, 80) : `custom-${id.slice(0, 60)}`,
      name,
      icon,
      category,
      isAllergen,
      ...(allergenGroup ? { allergenGroup } : {}),
      recommendedPhase,
      ...(servingSuggestion ? { servingSuggestion } : {}),
      ...(image ? { image } : {}),
      ...(updatedAt ? { updatedAt } : {}),
      attempts,
      status: calculateFoodStatusSafe(attempts, introducedPrior),
      allergenWarningAcknowledged: Boolean(obj.allergenWarningAcknowledged),
      ...(introducedPrior ? { introducedPrior } : {}),
      ...(introducedPriorAt !== undefined ? { introducedPriorAt } : {}),
    });
  }

  return [...mergedInitial, ...customFoods];
};

const sanitizeMilestoneMap = <T extends string>(
  raw: unknown,
  allowedKeys: readonly T[]
): Partial<Record<T, MilestoneEntry>> | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Partial<Record<T, MilestoneEntry>> = {};
  for (const key of allowedKeys) {
    const val = (raw as Record<string, unknown>)[key];
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    const obj = val as Record<string, unknown>;
    if (typeof obj.achieved !== 'boolean') continue;
    const at = sanitizeTimestamp(obj.at) ?? 0;
    out[key] = { achieved: obj.achieved, at };
  }
  return Object.keys(out).length ? out : undefined;
};

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const sanitizeHHMM = (raw: unknown, fallback: string): string =>
  typeof raw === 'string' && HHMM_REGEX.test(raw) ? raw : fallback;

export const sanitizeNotificationPrefs = (raw: unknown): NotificationPreferences | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const out: NotificationPreferences = {};

  if (typeof obj.privateLockScreen === 'boolean') {
    out.privateLockScreen = obj.privateLockScreen;
  }

  if (obj.supplements && typeof obj.supplements === 'object' && !Array.isArray(obj.supplements)) {
    const s = obj.supplements as Record<string, unknown>;
    out.supplements = {
      enabled: Boolean(s.enabled),
      time: sanitizeHHMM(s.time, '19:00'),
      ...(typeof s.split === 'boolean' ? { split: s.split } : {}),
      ...(typeof s.vitaminDTime === 'string' && HHMM_REGEX.test(s.vitaminDTime)
        ? { vitaminDTime: s.vitaminDTime }
        : {}),
      ...(typeof s.skipIfLoggedToday === 'boolean' ? { skipIfLoggedToday: s.skipIfLoggedToday } : {}),
    };
  }

  if (obj.dailyFeeding && typeof obj.dailyFeeding === 'object' && !Array.isArray(obj.dailyFeeding)) {
    const d = obj.dailyFeeding as Record<string, unknown>;
    const type = d.type === 'both' || d.type === 'tastes' || d.type === 'log' ? d.type : 'both';
    out.dailyFeeding = {
      enabled: Boolean(d.enabled),
      time: sanitizeHHMM(d.time, '10:00'),
      type,
      ...(typeof d.skipIfLoggedToday === 'boolean' ? { skipIfLoggedToday: d.skipIfLoggedToday } : {}),
    };
  }

  if (obj.allergenWatch && typeof obj.allergenWatch === 'object' && !Array.isArray(obj.allergenWatch)) {
    const w = obj.allergenWatch as Record<string, unknown>;
    out.allergenWatch = {
      enabled: typeof w.enabled === 'boolean' ? w.enabled : true,
      durationMinutes: w.durationMinutes === 180 ? 180 : 120,
    };
  }

  return Object.keys(out).length > 0 ? out : undefined;
};

export const sanitizeImportedProfile = (
  raw: unknown,
  initialFoods: FoodItem[]
): Omit<Profile, 'id'> & { id?: string } | null => {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 60) : '';
  if (!name || !Array.isArray(obj.foods)) return null;

  const birthDate =
    typeof obj.birthDate === 'string' && ISO_DATE_REGEX.test(obj.birthDate) ? obj.birthDate : undefined;
  const avatar = isSafeImageDataUrl(obj.avatar) ? obj.avatar : undefined;
  const sex = obj.sex === 'boy' || obj.sex === 'girl' ? obj.sex : undefined;
  const gestationalWeeks =
    typeof obj.gestationalWeeks === 'number' && Number.isInteger(obj.gestationalWeeks) &&
    obj.gestationalWeeks >= 22 && obj.gestationalWeeks <= 42
      ? obj.gestationalWeeks
      : undefined;
  const earlyIronPrescribed = obj.earlyIronPrescribed === true;
  const allergyRisk = sanitizeAllergyRisk(obj.allergyRisk);
  const allergyRiskDoctorApproved = obj.allergyRiskDoctorApproved === true;
  const supplementLog = sanitizeSupplementLog(obj.supplementLog);
  const supplementsHidden = obj.supplementsHidden === true;
  const feedingStyle = VALID_FEEDING_STYLES.includes(obj.feedingStyle as FeedingStyle)
    ? (obj.feedingStyle as FeedingStyle)
    : undefined;
  const textureMilestones = sanitizeMilestoneMap<TextureMilestoneId>(obj.textureMilestones, VALID_TEXTURE_IDS);
  const eatingSkills = sanitizeMilestoneMap<EatingSkillId>(obj.eatingSkills, VALID_SKILL_IDS);
  const metaUpdatedAt = sanitizeTimestamp(obj.metaUpdatedAt);
  const deletedAttempts = sanitizeTombstones(obj.deletedAttempts);
  const deletedFoods = sanitizeTombstones(obj.deletedFoods);
  const reminderEnabled = typeof obj.reminderEnabled === 'boolean' ? obj.reminderEnabled : undefined;
  const reminderTime =
    typeof obj.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(obj.reminderTime)
      ? obj.reminderTime
      : undefined;
  const reminderType =
    obj.reminderType === 'both' || obj.reminderType === 'tastes' || obj.reminderType === 'log'
      ? obj.reminderType
      : undefined;
  const notificationPrefs = sanitizeNotificationPrefs(obj.notificationPrefs);

  return {
    ...(typeof obj.id === 'string' && obj.id.trim() ? { id: obj.id.trim().slice(0, 80) } : {}),
    name,
    ...(birthDate ? { birthDate } : {}),
    ...(avatar ? { avatar } : {}),
    ...(sex ? { sex } : {}),
    ...(gestationalWeeks ? { gestationalWeeks } : {}),
    ...(earlyIronPrescribed ? { earlyIronPrescribed } : {}),
    ...(allergyRisk ? { allergyRisk } : {}),
    ...(allergyRiskDoctorApproved ? { allergyRiskDoctorApproved } : {}),
    ...(supplementLog ? { supplementLog } : {}),
    ...(supplementsHidden ? { supplementsHidden } : {}),
    ...(feedingStyle ? { feedingStyle } : {}),
    ...(textureMilestones ? { textureMilestones } : {}),
    ...(eatingSkills ? { eatingSkills } : {}),
    ...(metaUpdatedAt ? { metaUpdatedAt } : {}),
    ...(deletedAttempts ? { deletedAttempts } : {}),
    ...(deletedFoods ? { deletedFoods } : {}),
    ...(reminderEnabled !== undefined ? { reminderEnabled } : {}),
    ...(reminderTime ? { reminderTime } : {}),
    ...(reminderType ? { reminderType } : {}),
    ...(notificationPrefs ? { notificationPrefs } : {}),
    foods: sanitizeFoodsList(obj.foods, initialFoods),
  };
};

export const parseAndSanitizeBackup = (
  jsonText: string,
  initialFoods: FoodItem[]
): { profiles: Profile[]; activeProfileId: string } | null => {
  try {
    const parsed = safeJsonParse(jsonText);
    let rawProfiles: unknown[] = [];
    let importedActiveId = '';

    if (Array.isArray(parsed)) {
      rawProfiles = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const container = parsed as Record<string, unknown>;
      if (Array.isArray(container.profiles)) {
        rawProfiles = container.profiles;
        if (typeof container.activeProfileId === 'string') {
          importedActiveId = container.activeProfileId;
        }
      }
    }

    if (rawProfiles.length === 0 || rawProfiles.length > 20) return null;

    const profiles: Profile[] = [];
    const usedIds = new Set<string>();

    for (const rawProfile of rawProfiles) {
      const sanitized = sanitizeImportedProfile(rawProfile, initialFoods);
      if (!sanitized) return null;
      let id = sanitized.id || generateId('profile-');
      if (usedIds.has(id)) id = generateId('profile-');
      usedIds.add(id);
      profiles.push({ ...sanitized, id });
    }

    const activeProfileId = profiles.some(p => p.id === importedActiveId)
      ? importedActiveId
      : profiles[0].id;

    return { profiles, activeProfileId };
  } catch {
    return null;
  }
};

export const parseAndSanitizeSyncPayload = (
  base64Code: string,
  initialFoods: FoodItem[]
): (Omit<Profile, 'id'> & { id?: string }) | null => {
  try {
    const decoded = decodeUtf8Base64(base64Code);
    const parsed = safeJsonParse(decoded);
    return sanitizeImportedProfile(parsed, initialFoods);
  } catch {
    return null;
  }
};
