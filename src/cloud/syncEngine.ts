/**
 * Keeps this device's profiles and the family's cloud copy in step.
 *
 * - The device stays the source of truth for the screen; the app works the same offline.
 * - Local changes are pushed a moment after they happen, each profile in a
 *   transaction that merges with whatever another parent saved meanwhile.
 * - Changes from other devices arrive through a live listener and are merged in.
 * - One Firestore document per baby keeps reads and writes low (free-tier friendly).
 */
import type { Profile } from '../types';
import { getFirebase, type FirebaseKit } from './firebase';
import {
  fromCloudProfile,
  mergeCloudProfiles,
  MAX_CLOUD_PROFILE_CHARS,
  parseCloudProfile,
  planFirstLink,
  profileTombstone,
  sameCloudProfile,
  stableStringify,
  toCloudProfile,
  type CloudProfile,
} from './model';
import { CloudError } from './api';
import { clearPendingProfileDeletes, getLinkedFamily, getPendingProfileDeletes, setLinkedFamily } from './localState';
import { loadPhotoMap } from '../utils/storage';

export type SyncState = 'starting' | 'syncing' | 'synced' | 'offline' | 'error';

export interface SyncStatus {
  state: SyncState;
  lastSyncedAt?: number;
  error?: unknown;
}

export interface SyncHost {
  getProfiles: () => Profile[];
  /** Apply a change to the local profile list (functional, so concurrent edits are not lost). */
  applyProfiles: (updater: (prev: Profile[]) => Profile[]) => void;
  /** Profiles that got a new id during the first link (so the active profile can follow). */
  onRenamed: (renamed: Record<string, string>) => void;
  onStatus: (status: SyncStatus) => void;
}

const PUSH_DELAY_MS = 1500;
const RETRY_DELAY_MS = 30_000;

const errorCode = (err: unknown): string =>
  err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';

const isOfflineError = (err: unknown) => {
  const code = errorCode(err);
  return code === 'unavailable' || code === 'deadline-exceeded' || !navigator.onLine;
};

export class SyncEngine {
  private kit: FirebaseKit | null = null;
  private unsubscribe: (() => void) | null = null;
  private pushTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private pushing = false;
  private pushAgain = false;
  private stopped = false;
  /** Last state known to be in the cloud, per profile id (stable JSON). */
  private cloudState = new Map<string, string>();
  /** Local attempt photos loaded from the IndexedDB `photos` store, used to reattach photos on cloud merges. */
  private photoMap = new Map<string, string>();
  private lastSyncedAt: number | undefined;
  private readonly onOnline = () => this.schedulePush(0);

  constructor(
    private readonly familyId: string,
    private readonly host: SyncHost
  ) {}

  async start(): Promise<void> {
    this.host.onStatus({ state: 'starting' });
    this.kit = await getFirebase();
    if (this.stopped) return;
    this.photoMap = await loadPhotoMap();
    if (this.stopped) return;
    window.addEventListener('online', this.onOnline);
    try {
      if (getLinkedFamily() !== this.familyId) await this.firstLink();
      if (this.stopped) return;
      this.listen();
      // Give the screen a moment to take the first-link result before pushing.
      this.schedulePush(PUSH_DELAY_MS);
    } catch (err) {
      this.report(err);
      this.retryLater(() => void this.start());
    }
  }

  stop(): void {
    this.stopped = true;
    this.unsubscribe?.();
    this.unsubscribe = null;
    if (this.pushTimer) clearTimeout(this.pushTimer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    window.removeEventListener('online', this.onOnline);
  }

  /** Call after any local change; pushes shortly after the last one. */
  notifyLocalChange(): void {
    this.schedulePush(PUSH_DELAY_MS);
  }

  /** Push now (the "sync now" button). */
  syncNow(): void {
    this.schedulePush(0);
  }

  // -------------------------------------------------------------------------

  private profilesRef() {
    const { db, fsMod } = this.kit!;
    return fsMod.collection(db, 'families', this.familyId, 'profiles');
  }

  private profileRef(id: string) {
    const { db, fsMod } = this.kit!;
    return fsMod.doc(db, 'families', this.familyId, 'profiles', id);
  }

  /** First sign-in on this device for this family: combine local and cloud profiles. */
  private async firstLink(): Promise<void> {
    const { fsMod } = this.kit!;
    this.photoMap = await loadPhotoMap();
    const snap = await fsMod.getDocs(this.profilesRef());
    const cloud = snap.docs
      .map(d => parseCloudProfile(d.data(), d.id))
      .filter((c): c is CloudProfile => c !== null);
    const plan = planFirstLink(this.host.getProfiles(), cloud, Date.now(), this.photoMap);
    this.host.applyProfiles(() => plan.profiles);
    if (Object.keys(plan.renamed).length) this.host.onRenamed(plan.renamed);
    for (const c of cloud) this.cloudState.set(c.id, stableStringify(c));
    // Deletions made before this device was linked belong to other data; never send them.
    clearPendingProfileDeletes();
    setLinkedFamily(this.familyId);
  }

  private listen(): void {
    const { fsMod } = this.kit!;
    this.unsubscribe = fsMod.onSnapshot(
      this.profilesRef(),
      snap => {
        let needsPush = false;
        for (const change of snap.docChanges()) {
          const id = change.doc.id;
          if (change.type === 'removed') {
            // Documents are only hard-deleted when a whole family is deleted.
            this.cloudState.delete(id);
            continue;
          }
          const remote = parseCloudProfile(change.doc.data(), id);
          if (!remote) continue;
          this.cloudState.set(id, stableStringify(remote));
          if (remote.deleted) {
            this.host.applyProfiles(prev => prev.filter(p => p.id !== id));
            continue;
          }
          // Decide from the latest known local copy...
          const known = this.host.getProfiles().find(p => p.id === id);
          const knownCloud = known ? toCloudProfile(known) : null;
          const merged = knownCloud ? mergeCloudProfiles(knownCloud, remote) : remote;
          if (!sameCloudProfile(merged, remote)) needsPush = true;
          if (knownCloud && sameCloudProfile(merged, knownCloud)) continue;
          // ...and apply with an updater that merges against the real current state.
          this.host.applyProfiles(prev => {
            const local = prev.find(p => p.id === id);
            if (!local) return [...prev, fromCloudProfile(remote, undefined, this.photoMap)];
            const localCloud = toCloudProfile(local);
            const next = mergeCloudProfiles(localCloud, remote);
            if (sameCloudProfile(next, localCloud)) return prev;
            const updated = fromCloudProfile(next, local, this.photoMap);
            return prev.map(p => (p.id === id ? updated : p));
          });
        }
        if (!snap.metadata.fromCache) this.markSynced();
        if (needsPush) this.schedulePush(PUSH_DELAY_MS);
      },
      err => {
        this.report(err);
        this.unsubscribe = null;
        this.retryLater(() => {
          if (!this.stopped) this.listen();
        });
      }
    );
  }

  private schedulePush(delay: number): void {
    if (this.stopped || !this.kit) return;
    if (this.pushTimer) clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => void this.push(), delay);
  }

  private async push(): Promise<void> {
    if (this.stopped || !this.kit) return;
    if (this.pushing) {
      this.pushAgain = true;
      return;
    }
    this.pushing = true;
    try {
      const pendingDeletes = getPendingProfileDeletes();
      const dirty = this.host
        .getProfiles()
        .filter(p => !(p.id in pendingDeletes))
        .filter(p => this.cloudState.get(p.id) !== stableStringify(toCloudProfile(p)));
      if (dirty.length === 0 && Object.keys(pendingDeletes).length === 0) {
        this.markSynced();
        return;
      }
      this.host.onStatus({ state: 'syncing', lastSyncedAt: this.lastSyncedAt });
      for (const [id, at] of Object.entries(pendingDeletes)) {
        await this.writeMerged(id, profileTombstone(id, at));
        clearPendingProfileDeletes([id]);
      }
      for (const profile of dirty) {
        const merged = await this.writeMerged(profile.id, toCloudProfile(profile));
        if (merged.deleted) {
          this.host.applyProfiles(prev => prev.filter(p => p.id !== profile.id));
        } else {
          this.host.applyProfiles(prev =>
            prev.map(p => {
              if (p.id !== profile.id) return p;
              // Merge again with the latest local copy in case it changed while we were writing.
              const latest = mergeCloudProfiles(toCloudProfile(p), merged);
              return sameCloudProfile(latest, toCloudProfile(p)) ? p : fromCloudProfile(latest, p, this.photoMap);
            })
          );
        }
      }
      this.markSynced();
    } catch (err) {
      this.report(err);
      this.retryLater(() => this.schedulePush(0));
    } finally {
      this.pushing = false;
      if (this.pushAgain) {
        this.pushAgain = false;
        this.schedulePush(PUSH_DELAY_MS);
      }
    }
  }

  /** Read-merge-write in a transaction, so two parents saving at once never overwrite each other. */
  private async writeMerged(id: string, local: CloudProfile): Promise<CloudProfile> {
    const { db, fsMod } = this.kit!;
    const ref = this.profileRef(id);
    const merged = await fsMod.runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      const remote = snap.exists() ? parseCloudProfile(snap.data(), id) : null;
      const result = remote ? mergeCloudProfiles(local, remote) : local;
      if (!remote || !sameCloudProfile(result, remote)) {
        if (JSON.stringify(result).length > MAX_CLOUD_PROFILE_CHARS) throw new CloudError('profile-too-large');
        tx.set(ref, { ...result, serverUpdatedAt: fsMod.serverTimestamp() });
      }
      return result;
    });
    this.cloudState.set(id, stableStringify(merged));
    return merged;
  }

  private markSynced(): void {
    this.lastSyncedAt = Date.now();
    this.host.onStatus({ state: 'synced', lastSyncedAt: this.lastSyncedAt });
  }

  private report(err: unknown): void {
    if (this.stopped) return;
    const offline = isOfflineError(err);
    if (!offline) console.warn('Cloud sync error', err);
    this.host.onStatus({ state: offline ? 'offline' : 'error', lastSyncedAt: this.lastSyncedAt, error: err });
  }

  private retryLater(fn: () => void): void {
    if (this.stopped) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.stopped) fn();
    }, RETRY_DELAY_MS);
  }
}
