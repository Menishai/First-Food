/**
 * Zero-dependency, security-hardened ZIP backup builder & reader for TeimaLI.
 *
 * Layout inside the archive:
 *   backup.json             — lean profiles JSON (attempt `photo` omitted, referenced by attempt id)
 *   photos/<attemptId>.jpg  — binary JPEG/PNG/WebP images (uncompressed STORE entries)
 *
 * Security invariants enforced on import:
 * - Only uncompressed STORE entries (compression method === 0) are accepted (blocks zip bombs).
 * - Strict path allowlist: only `backup.json` and `photos/<safeId>.(jpg|jpeg|png|webp)` (blocks zip-slip).
 * - Per-entry size caps (8 MB for JSON, 350 KB per photo), entry count cap (1,000), and total archive cap (45 MB).
 * - Every entry's IEEE 802.3 CRC-32 checksum is verified before decoding.
 * - Restored profiles pass through `parseAndSanitizeBackup` and every photo through `isSafeImageDataUrl`.
 */
import type { FoodItem, Profile } from '../types';
import { isSafeImageDataUrl, parseAndSanitizeBackup } from './security';

const ZIP_LOCAL_HEADER_SIG = 0x04034b50;
const ZIP_CENTRAL_HEADER_SIG = 0x02014b50;
const ZIP_EOCD_SIG = 0x06054b50;
const ZIP_METHOD_STORE = 0;

export const MAX_ZIP_ARCHIVE_BYTES = 45 * 1024 * 1024; // 45 MB total cap
export const MAX_ZIP_JSON_BYTES = 8 * 1024 * 1024; // 8 MB backup.json cap
export const MAX_ZIP_PHOTO_BYTES = 350 * 1024; // 350 KB per binary photo (~465 KB base64)
export const MAX_ZIP_ENTRIES = 1000;

const ALLOWED_PHOTO_PATH_REGEX = /^photos\/([A-Za-z0-9_-]{1,80})\.(jpg|jpeg|png|webp)$/;
const DATA_URL_PHOTO_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const base64ToBytes = (b64: string): Uint8Array => {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
};

const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
};

const mimeFromExt = (ext: string): string => {
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
};

const extFromMimeSubtype = (subtype: string): string => {
  if (subtype === 'png') return 'png';
  if (subtype === 'webp') return 'webp';
  return 'jpg';
};

export interface ZipEntryInput {
  path: string;
  data: Uint8Array;
}

/** Builds an uncompressed (STORE) ZIP archive from binary entries. */
export const buildStoredZip = (entries: ZipEntryInput[]): Uint8Array => {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path);
    const dataBytes = entry.data;
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, ZIP_LOCAL_HEADER_SIG, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, ZIP_METHOD_STORE, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, ZIP_CENTRAL_HEADER_SIG, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, ZIP_METHOD_STORE, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, ZIP_EOCD_SIG, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of localParts) {
    output.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    output.set(p, pos);
    pos += p.length;
  }
  output.set(eocd, pos);
  return output;
};

const safePhotoFileId = (attemptId: string): string => {
  const cleaned = attemptId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80);
  return cleaned || 'photo';
};

/**
 * Packs all profiles and their attempt photos into a portable uncompressed ZIP archive.
 * Attempt photos are written as separate binary files (`photos/<id>.jpg`) so backups
 * with 100+ crisp 800px photos never hit JSON size limits.
 */
export const buildBackupZipBytes = (profiles: Profile[], activeProfileId: string): Uint8Array => {
  const entries: ZipEntryInput[] = [];
  const usedPaths = new Set<string>();
  const photoRefs: Record<string, string> = {};

  const leanProfiles = profiles.map(profile => ({
    ...profile,
    foods: profile.foods.map(food => ({
      ...food,
      attempts: food.attempts.map(attempt => {
        if (!attempt.photo) return attempt;
        const match = DATA_URL_PHOTO_REGEX.exec(attempt.photo);
        if (!match) {
          const { photo: _bad, ...rest } = attempt;
          return rest;
        }
        const ext = extFromMimeSubtype(match[1]);
        const baseId = safePhotoFileId(attempt.id);
        let path = `photos/${baseId}.${ext}`;
        let suffix = 1;
        while (usedPaths.has(path)) {
          path = `photos/${baseId.slice(0, 70)}_${suffix++}.${ext}`;
        }
        try {
          const bin = base64ToBytes(match[2]);
          if (bin.length <= MAX_ZIP_PHOTO_BYTES) {
            usedPaths.add(path);
            photoRefs[attempt.id] = path;
            entries.push({ path, data: bin });
          }
        } catch {
          // Drop malformed base64 photo
        }
        const { photo: _extracted, ...rest } = attempt;
        return rest;
      }),
    })),
  }));

  const backupJson = JSON.stringify(
    {
      app: 'טעימלי (TeimaLI)',
      version: '2.1',
      format: 'teimali-zip-v1',
      activeProfileId,
      exportedAt: new Date().toISOString(),
      photoRefs,
      profiles: leanProfiles,
    },
    null,
    2
  );

  entries.unshift({
    path: 'backup.json',
    data: new TextEncoder().encode(backupJson),
  });

  return buildStoredZip(entries);
};

export const buildBackupZipBlob = (profiles: Profile[], activeProfileId: string): Blob => {
  const bytes = buildBackupZipBytes(profiles, activeProfileId);
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' });
};

/**
 * Parses and validates an uncompressed backup ZIP archive.
 * Returns null if any security check fails (compression, bad path, CRC mismatch, size cap).
 */
export const readValidatedBackupZip = (
  bytes: Uint8Array
): { backupJsonText: string; photosByPath: Map<string, string>; photosById: Map<string, string> } | null => {
  if (bytes.length < 22 || bytes.length > MAX_ZIP_ARCHIVE_BYTES) return null;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8', { fatal: true });

  // Locate EOCD signature scanning backwards within max ZIP comment range (65535 + 22)
  const minEocdOffset = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minEocdOffset; i--) {
    if (view.getUint32(i, true) === ZIP_EOCD_SIG) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return null;

  const entryCount = view.getUint16(eocdOffset + 10, true);
  const centralSize = view.getUint32(eocdOffset + 12, true);
  const centralOffset = view.getUint32(eocdOffset + 16, true);

  if (entryCount === 0 || entryCount > MAX_ZIP_ENTRIES) return null;
  if (centralOffset + centralSize > eocdOffset) return null;

  let backupJsonText: string | null = null;
  const photosByPath = new Map<string, string>();
  const photosById = new Map<string, string>();
  let totalDecodedBytes = 0;
  let cursor = centralOffset;

  for (let i = 0; i < entryCount; i++) {
    if (cursor + 46 > centralOffset + centralSize) return null;
    if (view.getUint32(cursor, true) !== ZIP_CENTRAL_HEADER_SIG) return null;

    const method = view.getUint16(cursor + 10, true);
    const expectedCrc = view.getUint32(cursor + 16, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    // Security: strictly reject compressed entries (blocks zip bombs) and size mismatches.
    if (method !== ZIP_METHOD_STORE || compressedSize !== uncompressedSize) return null;
    if (cursor + 46 + nameLen + extraLen + commentLen > centralOffset + centralSize) return null;

    let path: string;
    try {
      path = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    } catch {
      return null;
    }
    cursor += 46 + nameLen + extraLen + commentLen;

    // Security: strict allowlist of allowed file paths (blocks zip-slip and unexpected files).
    const isJson = path === 'backup.json';
    const photoMatch = ALLOWED_PHOTO_PATH_REGEX.exec(path);
    if (!isJson && !photoMatch) return null;

    const maxAllowed = isJson ? MAX_ZIP_JSON_BYTES : MAX_ZIP_PHOTO_BYTES;
    if (uncompressedSize > maxAllowed) return null;
    totalDecodedBytes += uncompressedSize;
    if (totalDecodedBytes > MAX_ZIP_ARCHIVE_BYTES) return null;

    // Verify matching Local File Header
    if (localHeaderOffset + 30 > centralOffset) return null;
    if (view.getUint32(localHeaderOffset, true) !== ZIP_LOCAL_HEADER_SIG) return null;
    const localMethod = view.getUint16(localHeaderOffset + 8, true);
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    if (localMethod !== ZIP_METHOD_STORE) return null;

    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + uncompressedSize;
    if (dataEnd > centralOffset) return null;

    const entryData = bytes.subarray(dataStart, dataEnd);
    if (crc32(entryData) !== expectedCrc) return null;

    if (isJson) {
      if (backupJsonText !== null) return null; // duplicate backup.json
      try {
        backupJsonText = decoder.decode(entryData);
      } catch {
        return null;
      }
    } else if (photoMatch) {
      const id = photoMatch[1];
      const ext = photoMatch[2];
      const dataUrl = `data:${mimeFromExt(ext)};base64,${bytesToBase64(entryData)}`;
      if (!isSafeImageDataUrl(dataUrl)) return null;
      photosByPath.set(path, dataUrl);
      photosById.set(id, dataUrl);
    }
  }

  if (!backupJsonText) return null;
  return { backupJsonText, photosByPath, photosById };
};

/**
 * Parses and sanitizes EITHER a TeimaLI ZIP backup archive (`PK\x03\x04`) OR a legacy
 * UTF-8 JSON backup file, returning fully sanitized profiles with reattached photos.
 */
export const parseBackupBytes = (
  bytes: Uint8Array,
  initialFoods: FoodItem[]
): { profiles: Profile[]; activeProfileId: string } | null => {
  const isZip =
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;

  if (!isZip) {
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return parseAndSanitizeBackup(text, initialFoods);
    } catch {
      return null;
    }
  }

  const zip = readValidatedBackupZip(bytes);
  if (!zip) return null;

  const base = parseAndSanitizeBackup(zip.backupJsonText, initialFoods);
  if (!base) return null;

  // Read optional `photoRefs` map from backup.json to match attempt ids to `photos/<id>.jpg`.
  let photoRefs: Record<string, string> = {};
  try {
    const raw = JSON.parse(zip.backupJsonText) as Record<string, unknown>;
    if (raw && typeof raw.photoRefs === 'object' && raw.photoRefs && !Array.isArray(raw.photoRefs)) {
      for (const [k, v] of Object.entries(raw.photoRefs as Record<string, unknown>)) {
        if (typeof v === 'string') photoRefs[k] = v;
      }
    }
  } catch {
    // Ignore
  }

  const hydratedProfiles = base.profiles.map(profile => ({
    ...profile,
    foods: profile.foods.map(food => ({
      ...food,
      attempts: food.attempts.map(attempt => {
        if (attempt.photo) return attempt;
        const refPath = photoRefs[attempt.id];
        const photo =
          (refPath ? zip.photosByPath.get(refPath) : undefined) ??
          zip.photosById.get(safePhotoFileId(attempt.id));
        return photo && isSafeImageDataUrl(photo) ? { ...attempt, photo } : attempt;
      }),
    })),
  }));

  return { profiles: hydratedProfiles, activeProfileId: base.activeProfileId };
};
