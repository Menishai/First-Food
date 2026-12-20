/**
 * Security-rules tests against the Firestore emulator (`npm run test:rules`).
 * Each "client" is a separate Firebase app signed in as a fake user.
 */
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  arrayRemove,
  arrayUnion,
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';

const PROJECT = 'demo-teimali';
const HOST = '127.0.0.1';
const PORT = 8080;
const BASE = `http://${HOST}:${PORT}`;

const apps: FirebaseApp[] = [];
let counter = 0;

const client = (uid?: string): Firestore => {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'demo-key' }, `t${++counter}`);
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, HOST, PORT, uid ? { mockUserToken: { sub: uid, user_id: uid } } : undefined);
  return db;
};

const denied = async (p: Promise<unknown>) => {
  await expect(p).rejects.toMatchObject({ code: 'permission-denied' });
};

/** Writes as an administrator (bypasses rules) using the emulator's REST API. */
const adminSet = async (path: string, fields: Record<string, unknown>) => {
  const toValue = (v: unknown): unknown => {
    if (v instanceof Date) return { timestampValue: v.toISOString() };
    if (typeof v === 'string') return { stringValue: v };
    if (typeof v === 'number') return { integerValue: String(v) };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
    if (v && typeof v === 'object')
      return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toValue(x)])) } };
    return { nullValue: null };
  };
  const res = await fetch(`${BASE}/v1/projects/${PROJECT}/databases/(default)/documents/${path}`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, toValue(v)])) }),
  });
  if (!res.ok) throw new Error(`adminSet ${path}: ${res.status} ${await res.text()}`);
};

const member = (name: string) => ({ name, email: `${name}@example.com`, joinedAt: serverTimestamp() });

const createFamily = async (db: Firestore, uid: string, familyId: string) =>
  setDoc(doc(db, 'families', familyId), {
    ownerUid: uid,
    memberUids: [uid],
    members: { [uid]: member(uid) },
    createdAt: serverTimestamp(),
  });

const profile = (id: string, extra: Record<string, unknown> = {}) => ({
  v: 1,
  id,
  name: 'נועה',
  metaUpdatedAt: Date.now(),
  foods: { f1: { attempts: [{ id: 'a1', date: '2026-12-01', amount: 'טעימה', reaction: 'אהב/ה' }] } },
  serverUpdatedAt: serverTimestamp(),
  ...extra,
});

const inviteFor = (familyId: string, uid: string, ttlMs = 48 * 3600 * 1000) => ({
  familyId,
  createdBy: uid,
  createdAt: serverTimestamp(),
  expiresAt: Timestamp.fromMillis(Date.now() + ttlMs),
});

beforeEach(async () => {
  await fetch(`${BASE}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
});

afterAll(async () => {
  await Promise.all(apps.map(app => deleteApp(app)));
});

describe('users/{uid}', () => {
  it('lets parents manage only their own record', async () => {
    const alice = client('alice');
    await setDoc(doc(alice, 'users', 'alice'), { familyId: 'fam', consentVersion: '2026-12', consentAt: serverTimestamp() });
    expect((await getDoc(doc(alice, 'users', 'alice'))).data()?.familyId).toBe('fam');
    await denied(getDoc(doc(client('bob'), 'users', 'alice')));
    await denied(setDoc(doc(client('bob'), 'users', 'alice'), { familyId: 'x' }));
    await denied(setDoc(doc(alice, 'users', 'alice'), { isAdmin: true }));
    await denied(getDoc(doc(client(), 'users', 'alice')));
  });
});

describe('families', () => {
  it('can be created only with yourself as the single owner', async () => {
    const alice = client('alice');
    await createFamily(alice, 'alice', 'fam');
    await denied(
      setDoc(doc(alice, 'families', 'fam2'), {
        ownerUid: 'alice',
        memberUids: ['alice', 'bob'],
        members: { alice: member('alice'), bob: member('bob') },
        createdAt: serverTimestamp(),
      })
    );
    await denied(createFamily(alice, 'bob', 'fam3'));
  });

  it('are readable by members only', async () => {
    await createFamily(client('alice'), 'alice', 'fam');
    expect((await getDoc(doc(client('alice'), 'families', 'fam'))).exists()).toBe(true);
    await denied(getDoc(doc(client('mallory'), 'families', 'fam')));
  });

  it('cannot be joined without a valid invite', async () => {
    await createFamily(client('alice'), 'alice', 'fam');
    const bob = client('bob');
    await denied(
      updateDoc(doc(bob, 'families', 'fam'), { memberUids: arrayUnion('bob'), 'members.bob': member('bob') })
    );
    await denied(
      updateDoc(doc(bob, 'families', 'fam'), {
        memberUids: arrayUnion('bob'),
        'members.bob': member('bob'),
        joinInvite: 'NOTACODE',
      })
    );
  });

  it('can be joined with an invite code, which then gives access to the profiles', async () => {
    const alice = client('alice');
    await createFamily(alice, 'alice', 'fam');
    await setDoc(doc(alice, 'families', 'fam', 'profiles', 'p1'), profile('p1'));
    await setDoc(doc(alice, 'invites', 'ABCD2345'), inviteFor('fam', 'alice'));

    const bob = client('bob');
    await denied(getDoc(doc(bob, 'families', 'fam', 'profiles', 'p1')));
    // Cannot sneak in a third person while joining.
    await denied(
      updateDoc(doc(bob, 'families', 'fam'), {
        memberUids: arrayUnion('bob', 'mallory'),
        'members.bob': member('bob'),
        'members.mallory': member('mallory'),
        joinInvite: 'ABCD2345',
      })
    );
    // Cannot take ownership while joining.
    await denied(
      updateDoc(doc(bob, 'families', 'fam'), {
        memberUids: arrayUnion('bob'),
        'members.bob': member('bob'),
        joinInvite: 'ABCD2345',
        ownerUid: 'bob',
      })
    );
    await updateDoc(doc(bob, 'families', 'fam'), {
      memberUids: arrayUnion('bob'),
      'members.bob': member('bob'),
      joinInvite: 'ABCD2345',
    });
    expect((await getDoc(doc(bob, 'families', 'fam', 'profiles', 'p1'))).data()?.name).toBe('נועה');
  });

  it('rejects expired invites and invites for another family', async () => {
    const alice = client('alice');
    await createFamily(alice, 'alice', 'fam');
    await createFamily(client('carol'), 'carol', 'other');
    await adminSet('invites/EXPRD234', { familyId: 'fam', createdBy: 'alice', expiresAt: new Date(Date.now() - 60_000) });
    await setDoc(doc(client('carol'), 'invites', 'THER2345'), inviteFor('other', 'carol'));
    const bob = client('bob');
    await denied(
      updateDoc(doc(bob, 'families', 'fam'), { memberUids: arrayUnion('bob'), 'members.bob': member('bob'), joinInvite: 'EXPRD234' })
    );
    await denied(
      updateDoc(doc(bob, 'families', 'fam'), { memberUids: arrayUnion('bob'), 'members.bob': member('bob'), joinInvite: 'THER2345' })
    );
  });

  it('lets the owner remove members and hand over ownership; members can only leave', async () => {
    await adminSet('families/fam', {
      ownerUid: 'alice',
      memberUids: ['alice', 'bob', 'carol'],
      members: { alice: { name: 'alice' }, bob: { name: 'bob' }, carol: { name: 'carol' } },
    });
    const bob = client('bob');
    // A member cannot remove someone else or take ownership.
    await denied(updateDoc(doc(bob, 'families', 'fam'), { memberUids: arrayRemove('carol'), 'members.carol': deleteField() }));
    await denied(updateDoc(doc(bob, 'families', 'fam'), { ownerUid: 'bob' }));
    // A member can leave.
    await updateDoc(doc(bob, 'families', 'fam'), { memberUids: arrayRemove('bob'), 'members.bob': deleteField() });
    await denied(getDoc(doc(bob, 'families', 'fam', 'profiles', 'p1')));

    const alice = client('alice');
    // The owner cannot leave without handing over ownership...
    await denied(updateDoc(doc(alice, 'families', 'fam'), { memberUids: arrayRemove('alice'), 'members.alice': deleteField() }));
    // ...but can hand it over and leave in one step.
    await updateDoc(doc(alice, 'families', 'fam'), {
      ownerUid: 'carol',
      memberUids: arrayRemove('alice'),
      'members.alice': deleteField(),
    });
    expect((await getDoc(doc(client('carol'), 'families', 'fam'))).data()?.ownerUid).toBe('carol');
  });

  it('lets members (only) record the family Premium, with a bounded date', async () => {
    await adminSet('families/fam', {
      ownerUid: 'alice',
      memberUids: ['alice', 'bob'],
      members: { alice: { name: 'alice' }, bob: { name: 'bob' } },
    });
    const month = Date.now() + 30 * 24 * 3600 * 1000;
    await updateDoc(doc(client('bob'), 'families', 'fam'), { premiumUntil: month });
    await denied(updateDoc(doc(client('mallory'), 'families', 'fam'), { premiumUntil: month }));
    await denied(updateDoc(doc(client('bob'), 'families', 'fam'), { premiumUntil: Date.now() + 5 * 365 * 24 * 3600 * 1000 }));
    await denied(updateDoc(doc(client('bob'), 'families', 'fam'), { premiumUntil: month, ownerUid: 'bob' }));
  });

  it('can be deleted by the owner only', async () => {
    await adminSet('families/fam', {
      ownerUid: 'alice',
      memberUids: ['alice', 'bob'],
      members: { alice: { name: 'alice' }, bob: { name: 'bob' } },
    });
    await denied(deleteDoc(doc(client('bob'), 'families', 'fam')));
    await deleteDoc(doc(client('alice'), 'families', 'fam'));
  });
});

describe('profiles', () => {
  it('are readable and writable by family members only, with a fixed shape', async () => {
    const alice = client('alice');
    await createFamily(alice, 'alice', 'fam');
    await setDoc(doc(alice, 'families', 'fam', 'profiles', 'p1'), profile('p1'));
    expect((await getDocs(collection(alice, 'families', 'fam', 'profiles'))).size).toBe(1);

    const mallory = client('mallory');
    await denied(getDoc(doc(mallory, 'families', 'fam', 'profiles', 'p1')));
    await denied(getDocs(collection(mallory, 'families', 'fam', 'profiles')));
    await denied(setDoc(doc(mallory, 'families', 'fam', 'profiles', 'p2'), profile('p2')));
    await denied(deleteDoc(doc(mallory, 'families', 'fam', 'profiles', 'p1')));

    await denied(setDoc(doc(alice, 'families', 'fam', 'profiles', 'p3'), profile('other-id')));
    await denied(setDoc(doc(alice, 'families', 'fam', 'profiles', 'p3'), profile('p3', { v: 2 })));
    await denied(setDoc(doc(alice, 'families', 'fam', 'profiles', 'p3'), profile('p3', { script: '<x>' })));
    await setDoc(doc(alice, 'families', 'fam', 'profiles', 'p1'), { v: 1, id: 'p1', deleted: true, deletedAt: Date.now() });
  });

  it('allows doctor approval, feedingStyle, textureMilestones and eatingSkills while rejecting invalid feedingStyle', async () => {
    const alice = client('alice');
    await createFamily(alice, 'alice', 'fam');

    await setDoc(
      doc(alice, 'families', 'fam', 'profiles', 'p1'),
      profile('p1', {
        gestationalWeeks: 34,
        earlyIronPrescribed: true,
        allergyRisk: { eczema: true },
        allergyRiskDoctorApproved: true,
        feedingStyle: 'blw',
        textureMilestones: { smooth_puree: { achieved: true, at: Date.now() } },
        eatingSkills: { open_cup: { achieved: true, at: Date.now() } },
        customFoods: [
          {
            id: 'custom-halva-1',
            name: 'ממרח חלבה ביתי',
            icon: '🥣',
            category: 'אלרגנים',
            isAllergen: true,
            allergenGroup: 'sesame',
            recommendedPhase: 2,
          },
        ],
      })
    );

    const snap = await getDoc(doc(alice, 'families', 'fam', 'profiles', 'p1'));
    expect(snap.data()?.allergyRiskDoctorApproved).toBe(true);
    expect(snap.data()?.earlyIronPrescribed).toBe(true);
    expect(snap.data()?.feedingStyle).toBe('blw');

    // Invalid feedingStyle or non-boolean earlyIronPrescribed must be rejected by Firestore rules
    await denied(
      setDoc(doc(alice, 'families', 'fam', 'profiles', 'p2'), profile('p2', { feedingStyle: 'invalid-style' }))
    );
    await denied(
      setDoc(doc(alice, 'families', 'fam', 'profiles', 'p3'), profile('p3', { earlyIronPrescribed: 'yes' }))
    );
  });
});

describe('invites', () => {
  it('are created by members, with a valid code and a short lifetime', async () => {
    const alice = client('alice');
    await createFamily(alice, 'alice', 'fam');
    await setDoc(doc(alice, 'invites', 'ABCD2345'), inviteFor('fam', 'alice'));
    await denied(setDoc(doc(alice, 'invites', 'abcd2345'), inviteFor('fam', 'alice')));
    await denied(setDoc(doc(alice, 'invites', 'ABCDE0O1'), inviteFor('fam', 'alice')));
    await denied(setDoc(doc(alice, 'invites', 'LNGLVE23'), inviteFor('fam', 'alice', 30 * 24 * 3600 * 1000)));
    await denied(setDoc(doc(client('mallory'), 'invites', 'MALLRY23'), inviteFor('fam', 'mallory')));
    // Cannot overwrite an existing invite.
    await denied(setDoc(doc(alice, 'invites', 'ABCD2345'), inviteFor('fam', 'alice')));
  });

  it('can be looked up by code but not listed by others', async () => {
    const alice = client('alice');
    await createFamily(alice, 'alice', 'fam');
    await setDoc(doc(alice, 'invites', 'ABCD2345'), inviteFor('fam', 'alice'));
    expect((await getDoc(doc(client('bob'), 'invites', 'ABCD2345'))).data()?.familyId).toBe('fam');
    await denied(getDoc(doc(client(), 'invites', 'ABCD2345')));
    await denied(getDocs(collection(client('bob'), 'invites')));
    expect((await getDocs(query(collection(alice, 'invites'), where('createdBy', '==', 'alice')))).size).toBe(1);
  });
});
