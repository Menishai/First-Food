import { describe, expect, it } from 'vitest';
import {
  fromCloudProfile,
  mergeCloudProfiles,
  namesCompatible,
  parseCloudProfile,
  planFirstLink,
  profileTombstone,
  sameCloudProfile,
  stableStringify,
  toCloudProfile,
  type CloudProfile,
} from '../cloud/model';
import { initialFoods } from '../data';
import type { Attempt, Profile } from '../types';

const NOW = Date.UTC(2026, 11, 13, 10);
const PHOTO = 'data:image/jpeg;base64,AAAA';

const att = (id: string, date: string, extra: Partial<Attempt> = {}): Attempt => ({
  id,
  date,
  amount: 'טעימה',
  reaction: 'אהב/ה',
  ...extra,
});

const makeProfile = (id: string, name: string, attemptsByFood: Record<string, Attempt[]> = {}, extra: Partial<Profile> = {}): Profile => ({
  id,
  name,
  foods: initialFoods.map(f => ({ ...f, attempts: attemptsByFood[f.id] ?? [] })),
  ...extra,
});

describe('cloud document conversion', () => {
  const local = makeProfile(
    'p1',
    'נועה',
    { f1: [att('a1', '2026-12-01', { photo: PHOTO, updatedAt: NOW - 1000 })], f26: [att('a2', '2026-12-02')] },
    {
      avatar: PHOTO,
      reminderEnabled: true,
      reminderTime: '09:00',
      birthDate: '2026-06-01',
      metaUpdatedAt: NOW - 5000,
      supplementLog: { '2026-12-12': { vitaminD: true, at: NOW - 2000 } },
    }
  );
  local.foods = local.foods.map(f => (f.id === 'f26' ? { ...f, allergenWarningAcknowledged: true } : f));

  it('leaves photos, the avatar and reminders on the device', () => {
    const cloud = toCloudProfile(local);
    const text = JSON.stringify(cloud);
    expect(text).not.toContain('data:image');
    expect(text).not.toContain('reminder');
    expect(cloud.foods?.f26?.ack).toBe(true);
    expect(Object.keys(cloud.foods ?? {})).toEqual(['f1', 'f26']);
  });

  it('round-trips and puts device-only data back', () => {
    const cloud = toCloudProfile(local);
    const back = fromCloudProfile(cloud, local);
    expect(back.avatar).toBe(PHOTO);
    expect(back.reminderTime).toBe('09:00');
    expect(back.foods.find(f => f.id === 'f1')!.attempts[0].photo).toBe(PHOTO);
    expect(back.foods.find(f => f.id === 'f1')!.status).toBe('בתהליך');
    expect(sameCloudProfile(toCloudProfile(back), cloud)).toBe(true);
  });

  it('parses only well-formed documents for the right id', () => {
    const cloud = toCloudProfile(local);
    expect(parseCloudProfile(cloud, 'p1')).not.toBeNull();
    expect(parseCloudProfile(cloud, 'other')).toBeNull();
    expect(parseCloudProfile({ ...cloud, v: 2 }, 'p1')).toBeNull();
    expect(parseCloudProfile({ v: 1, id: 'p1', name: 'x', foods: 'junk', customFoods: 'junk' }, 'p1')?.name).toBe('x');
    expect(parseCloudProfile({ v: 1, id: 'p1', deleted: true, deletedAt: 5 }, 'p1')).toEqual(profileTombstone('p1', 5));
  });

  it('produces the same text for the same data regardless of key order', () => {
    expect(stableStringify({ b: 1, a: [1, { d: 2, c: 3 }] })).toBe(stableStringify({ a: [1, { c: 3, d: 2 }], b: 1 }));
  });
});

describe('merging two devices', () => {
  const base = (patch: Partial<CloudProfile>): CloudProfile => ({ v: 1, id: 'p1', name: 'נועה', ...patch });

  it('combines tastes logged on both devices', () => {
    const a = base({ foods: { f1: { attempts: [att('a1', '2026-12-01')] } } });
    const b = base({ foods: { f1: { attempts: [att('b1', '2026-12-02')] }, f2: { attempts: [att('b2', '2026-12-03')] } } });
    const m = mergeCloudProfiles(a, b, NOW);
    expect(m.foods?.f1.attempts.map(x => x.id)).toEqual(['b1', 'a1']);
    expect(m.foods?.f2.attempts.map(x => x.id)).toEqual(['b2']);
  });

  it('keeps the newer edit of the same taste', () => {
    const a = base({ foods: { f1: { attempts: [att('a1', '2026-12-01', { reaction: 'ניטרלי', updatedAt: NOW - 10 })] } } });
    const b = base({ foods: { f1: { attempts: [att('a1', '2026-12-01', { reaction: 'סירב/ה', updatedAt: NOW - 5 })] } } });
    expect(mergeCloudProfiles(a, b, NOW).foods?.f1.attempts[0].reaction).toBe('סירב/ה');
    expect(mergeCloudProfiles(b, a, NOW).foods?.f1.attempts[0].reaction).toBe('סירב/ה');
  });

  it('applies deletions, unless the taste was edited again afterwards', () => {
    const logged = base({ foods: { f1: { attempts: [att('a1', '2026-12-01', { updatedAt: NOW - 100 })] } } });
    const deleted = base({ deletedAttempts: { a1: NOW - 50 } });
    expect(mergeCloudProfiles(logged, deleted, NOW).foods).toBeUndefined();
    const editedLater = base({ foods: { f1: { attempts: [att('a1', '2026-12-01', { updatedAt: NOW - 10 })] } } });
    expect(mergeCloudProfiles(editedLater, deleted, NOW).foods?.f1.attempts).toHaveLength(1);
  });

  it('keeps the baby details changed last', () => {
    const a = base({ name: 'נועה', birthDate: '2026-06-01', metaUpdatedAt: NOW - 100 });
    const b = base({ name: 'נועה כהן', birthDate: '2026-06-02', metaUpdatedAt: NOW - 50 });
    expect(mergeCloudProfiles(a, b, NOW)).toMatchObject({ name: 'נועה כהן', birthDate: '2026-06-02' });
  });

  it('keeps an allergen warning read on either device', () => {
    const a = base({ foods: { f26: { ack: true, attempts: [] } } });
    const b = base({});
    expect(mergeCloudProfiles(a, b, NOW).foods?.f26.ack).toBe(true);
  });

  it('lets a newer un-tick of a supplement win', () => {
    const a = base({ supplementLog: { '2026-12-12': { vitaminD: true, at: NOW - 100 } } });
    const b = base({ supplementLog: { '2026-12-12': { at: NOW - 50 } } });
    expect(mergeCloudProfiles(a, b, NOW).supplementLog?.['2026-12-12'].vitaminD).toBeUndefined();
  });

  it('removes a deleted custom food and its tastes', () => {
    const cf = { id: 'custom-x', name: 'קישוא ממולא', icon: '🥒', category: 'ירקות', isAllergen: false, updatedAt: NOW - 100 };
    const a = base({ customFoods: [cf], foods: { 'custom-x': { attempts: [att('c1', '2026-12-01')] } } });
    const b = base({ deletedFoods: { 'custom-x': NOW - 50 } });
    const m = mergeCloudProfiles(a, b, NOW);
    expect(m.customFoods).toBeUndefined();
    expect(m.foods).toBeUndefined();
  });

  it('lets a profile deletion win', () => {
    const a = base({ foods: { f1: { attempts: [att('a1', '2026-12-01')] } } });
    expect(mergeCloudProfiles(a, profileTombstone('p1', NOW), NOW)).toEqual(profileTombstone('p1', NOW));
  });

  it('gives the same result in either order and when merged twice', () => {
    const a = base({
      name: 'א',
      metaUpdatedAt: NOW - 1,
      foods: { f1: { attempts: [att('a1', '2026-12-01')] } },
      deletedAttempts: { zz: NOW - 3 },
    });
    const b = base({ name: 'ב', metaUpdatedAt: NOW - 1, foods: { f1: { ack: true, attempts: [att('b1', '2026-12-01')] } } });
    const ab = mergeCloudProfiles(a, b, NOW);
    expect(sameCloudProfile(ab, mergeCloudProfiles(b, a, NOW))).toBe(true);
    expect(sameCloudProfile(mergeCloudProfiles(ab, ab, NOW), ab)).toBe(true);
    expect(sameCloudProfile(mergeCloudProfiles(ab, a, NOW), ab)).toBe(true);
  });
});

describe('first sign-in on a device', () => {
  it('drops an untouched placeholder baby when the account already has babies', () => {
    const local = [makeProfile('1', 'התינוק/ת')];
    const cloud = [toCloudProfile(makeProfile('p-noa', 'נועה', { f1: [att('a1', '2026-12-01')] }))];
    const plan = planFirstLink(local, cloud, NOW);
    expect(plan.dropped).toEqual(['1']);
    expect(plan.profiles.map(p => p.name)).toEqual(['נועה']);
  });

  it('merges the same baby and keeps a different baby that shares an id', () => {
    const local = [
      makeProfile('1', 'נועה', { f1: [att('mine', '2026-12-05')] }),
      makeProfile('2', 'איתי', { f2: [att('his', '2026-12-05')] }),
    ];
    const cloud = [
      toCloudProfile(makeProfile('1', 'נועה', { f1: [att('theirs', '2026-12-04')] })),
      toCloudProfile(makeProfile('2', 'מיה', { f3: [att('hers', '2026-12-04')] })),
    ];
    const plan = planFirstLink(local, cloud, NOW);
    const noa = plan.profiles.find(p => p.id === '1')!;
    expect(noa.foods.find(f => f.id === 'f1')!.attempts.map(a => a.id).sort()).toEqual(['mine', 'theirs']);
    expect(Object.keys(plan.renamed)).toEqual(['2']);
    expect(plan.profiles.map(p => p.name).sort()).toEqual(['איתי', 'מיה', 'נועה']);
  });

  it('treats a placeholder name as the same baby', () => {
    expect(namesCompatible('התינוק/ת', 'נועה')).toBe(true);
    expect(namesCompatible('נועה', ' נועה ')).toBe(true);
    expect(namesCompatible('נועה', 'מיה')).toBe(false);
  });

  it('preserves newer profile fields when merging with an older app version on equal metaUpdatedAt', () => {
    const newerApp = toCloudProfile(
      makeProfile(
        '1',
        'נועה',
        {},
        {
          birthDate: '2026-11-01',
          gestationalWeeks: 34,
          earlyIronPrescribed: true,
          feedingStyle: 'blw',
          allergyRisk: { eczema: true },
          allergyRiskDoctorApproved: true,
          metaUpdatedAt: 5_000,
        }
      )
    );
    // Older app version does not know about earlyIronPrescribed / feedingStyle / allergyRiskDoctorApproved
    // and re-writes the profile with the same metaUpdatedAt when logging a taste.
    const olderApp = toCloudProfile(
      makeProfile(
        '1',
        'נועה',
        {},
        {
          birthDate: '2026-11-01',
          gestationalWeeks: 34,
          allergyRisk: { eczema: true },
          metaUpdatedAt: 5_000,
        }
      )
    );

    const ab = mergeCloudProfiles(newerApp, olderApp, NOW);
    const ba = mergeCloudProfiles(olderApp, newerApp, NOW);
    expect(sameCloudProfile(ab, ba)).toBe(true);
    expect(ab.earlyIronPrescribed).toBe(true);
    expect(ab.feedingStyle).toBe('blw');
    expect(ab.allergyRiskDoctorApproved).toBe(true);

    // An intentional clear with a strictly newer metaUpdatedAt still wins
    const intentionalClear = toCloudProfile(
      makeProfile(
        '1',
        'נועה',
        {},
        {
          birthDate: '2026-11-01',
          gestationalWeeks: 34,
          allergyRisk: { eczema: true },
          metaUpdatedAt: 6_000,
        }
      )
    );
    const cleared = mergeCloudProfiles(newerApp, intentionalClear, NOW);
    expect(cleared.earlyIronPrescribed).toBeUndefined();
    expect(cleared.feedingStyle).toBeUndefined();
    expect(cleared.allergyRiskDoctorApproved).toBeUndefined();
  });
});
