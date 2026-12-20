/**
 * Zero-dependency, security-hardened ZIP backup builder & reader for TeimaLI.
 *
 * Layout inside the archive:
 *   backup.json             — lean profiles JSON (attempt `photo` omitted, referenced by attempt id)
 *   photos/<attemptId>.jpg  — binary JPEG/PNG/WebP images (uncompressed STORE entries)
 *
 * Invariants enforced identically on BOTH export and import:
 * - Only uncompressed STORE entries (compression method === 0) are written/accepted (blocks zip bombs).
 * - Strict path allowlist: only `backup.json` and `photos/<safeId>.(jpg|jpeg|png|webp)` (blocks zip-slip).
 * - Shared caps: 8 MB for backup.json, 400 KB per binary photo, 1,500 entries, 120 MB total archive.
 *   Export enforces these exact caps (prioritizing newest photos) so an exported ZIP is NEVER
 *   silently rejected on restore, and warns the caller if any oldest photos had to be omitted.
 * - Every entry's IEEE 802.3 CRC-32 checksum is verified before decoding.
 * - Restored profiles pass through `parseAndSanitizeBackup` and every photo through `isSafeImageDataUrl`.
 */
import type { FoodItem, Profile } from '../types';
import { isSafeImageDataUrl, parseAndSanitizeBackup } from './security';

const ZIP_LOCAL_HEADER_SIG = 0x04034b50;
const ZIP_CENTRAL_HEADER_SIG = 0x02014b50;
const ZIP_EOCD_SIG = 0x06054b50;
const ZIP_METHOD_STORE = 0;

export const MAX_ZIP_ARCHIVE_BYTES = 120 * 1024 * 1024; // 120 MB total cap (~800-1,000 photos at 800px)
export const MAX_ZIP_JSON_BYTES = 8 * 1024 * 1024; // 8 MB backup.json cap
export const MAX_ZIP_PHOTO_BYTES = 400 * 1024; // 400 KB per binary photo
export const MAX_ZIP_ENTRIES = 1500; // backup.json + up to 1,499 photos

export interface ZipBackupLimits {
  maxArchiveBytes: number;
  maxJsonBytes: number;
  maxPhotoBytes: number;
  maxEntries: number;
}

export const DEFAULT_ZIP_LIMITS: ZipBackupLimits = {
  maxArchiveBytes: MAX_ZIP_ARCHIVE_BYTES,
  maxJsonBytes: MAX_ZIP_JSON_BYTES,
  maxPhotoBytes: MAX_ZIP_PHOTO_BYTES,
  maxEntries: MAX_ZIP_ENTRIES,
};

export type BackupParseErrorCode =
  | 'invalid-zip'
  | 'archive-too-large'
  | 'too-many-entries'
  | 'compressed-entry'
  | 'invalid-path'
  | 'photo-too-large'
  | 'json-too-large'
  | 'crc-mismatch'
  | 'invalid-data';

export interface ParseBackupResult {
  ok: boolean;
  profiles?: Profile[];
  activeProfileId?: string;
  code?: BackupParseErrorCode;
  message?: string;
}

export interface BuildBackupZipResult {
  bytes: Uint8Array;
  totalPhotos: number;
  includedPhotos: number;
  omittedPhotos: number;
  omittedReason?: 'archive-too-large' | 'too-many-entries' | 'photo-too-large' | 'invalid-photo';
}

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

/** Exact ZIP overhead (local header + central header) for one entry path. */
const zipEntryOverhead = (pathByteLen: number): number => 30 + pathByteLen + 46 + pathByteLen;

/**
 * Packs profiles and their attempt photos into a portable uncompressed ZIP archive,
 * strictly enforcing `limits` (matching restore limits) so an exported archive is
 * always restorable. If limits are reached, newest photos are prioritized and
 * `omittedPhotos` reports how many oldest/oversized photos were skipped.
 */
export const buildBackupZipResult = (
  profiles: Profile[],
  activeProfileId: string,
  limits: ZipBackupLimits = DEFAULT_ZIP_LIMITS
): BuildBackupZipResult => {
  const encoder = new TextEncoder();
  const usedPaths = new Set<string>();
  const photoRefs: Record<string, string> = {};

  interface PhotoCandidate {
    attemptId: string;
    sortKey: string;
    photo: string;
  }
  const candidates: PhotoCandidate[] = [];

  const leanProfiles = profiles.map(profile => ({
    ...profile,
    foods: profile.foods.map(food => ({
      ...food,
      attempts: food.attempts.map(attempt => {
        if (!attempt.photo) return attempt;
        candidates.push({
          attemptId: attempt.id,
          sortKey: `${attempt.date}T${attempt.time ?? '00:00'}`,
          photo: attempt.photo,
        });
        const { photo: _extracted, ...rest } = attempt;
        return rest;
      }),
    })),
  }));

  // Prioritize newest attempts if archive hits the entry or byte cap.
  candidates.sort((a, b) => b.sortKey.localeCompare(a.sortKey) || a.attemptId.localeCompare(b.attemptId));

  // Measure base backup.json without photoRefs first so we know exact remaining byte budget.
  const basePayload = {
    app: 'טעימלי (TeimaLI)',
    version: '2.1',
    format: 'teimali-zip-v1',
    activeProfileId,
    exportedAt: new Date().toISOString(),
    photoRefs,
    profiles: leanProfiles,
  };
  const baseJsonBytes = encoder.encode(JSON.stringify(basePayload, null, 2)).length;
  const jsonOverhead = zipEntryOverhead(encoder.encode('backup.json').length) + 22; // + EOCD

  let estimatedArchiveBytes = baseJsonBytes + jsonOverhead;
  const photoEntries: ZipEntryInput[] = [];
  let omittedPhotos = 0;
  let omittedReason: BuildBackupZipResult['omittedReason'];

  for (const candidate of candidates) {
    // Entry limit check (1 slot reserved for backup.json)
    if (1 + photoEntries.length >= limits.maxEntries) {
      omittedPhotos++;
      omittedReason ??= 'too-many-entries';
      continue;
    }

    const match = DATA_URL_PHOTO_REGEX.exec(candidate.photo);
    if (!match) {
      omittedPhotos++;
      omittedReason ??= 'invalid-photo';
      continue;
    }

    let bin: Uint8Array;
    try {
      bin = base64ToBytes(match[2]);
    } catch {
      omittedPhotos++;
      omittedReason ??= 'invalid-photo';
      continue;
    }

    if (bin.length > limits.maxPhotoBytes) {
      omittedPhotos++;
      omittedReason ??= 'photo-too-large';
      continue;
    }

    const ext = extFromMimeSubtype(match[1]);
    const baseId = safePhotoFileId(candidate.attemptId);
    let path = `photos/${baseId}.${ext}`;
    let suffix = 1;
    while (usedPaths.has(path)) {
      path = `photos/${baseId.slice(0, 70)}_${suffix++}.${ext}`;
    }

    const pathLen = encoder.encode(path).length;
    // Account for photo binary + ZIP headers + its entry line inside backup.json `photoRefs` (~120 bytes safety margin)
    const refJsonCost = encoder.encode(candidate.attemptId).length + pathLen + 16;
    const nextArchiveBytes = estimatedArchiveBytes + zipEntryOverhead(pathLen) + bin.length + refJsonCost;

    if (nextArchiveBytes > limits.maxArchiveBytes) {
      omittedPhotos++;
      omittedReason ??= 'archive-too-large';
      continue;
    }

    usedPaths.add(path);
    photoRefs[candidate.attemptId] = path;
    photoEntries.push({ path, data: bin });
    estimatedArchiveBytes = nextArchiveBytes;
  }

  const finalJsonBytes = encoder.encode(JSON.stringify(basePayload, null, 2));
  const allEntries: ZipEntryInput[] = [{ path: 'backup.json', data: finalJsonBytes }, ...photoEntries];
  const bytes = buildStoredZip(allEntries);

  return {
    bytes,
    totalPhotos: candidates.length,
    includedPhotos: photoEntries.length,
    omittedPhotos,
    ...(omittedReason ? { omittedReason } : {}),
  };
};

export const buildBackupZipBytes = (
  profiles: Profile[],
  activeProfileId: string,
  limits: ZipBackupLimits = DEFAULT_ZIP_LIMITS
): Uint8Array => buildBackupZipResult(profiles, activeProfileId, limits).bytes;

export const buildBackupZipBlob = (
  profiles: Profile[],
  activeProfileId: string,
  limits: ZipBackupLimits = DEFAULT_ZIP_LIMITS
): { blob: Blob; summary: Omit<BuildBackupZipResult, 'bytes'> } => {
  const { bytes, ...summary } = buildBackupZipResult(profiles, activeProfileId, limits);
  return {
    blob: new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' }),
    summary,
  };
};

interface ValidatedZipResult {
  ok: boolean;
  backupJsonText?: string;
  photosByPath?: Map<string, string>;
  photosById?: Map<string, string>;
  code?: BackupParseErrorCode;
  message?: string;
}

const formatMb = (bytes: number): string => `${Math.max(1, Math.round(bytes / (1024 * 1024)))}MB`;

/**
 * Parses and validates an uncompressed backup ZIP archive, returning a structured
 * error code and clear Hebrew explanation when any limit or security check fails.
 */
export const readValidatedBackupZipDetailed = (
  bytes: Uint8Array,
  limits: ZipBackupLimits = DEFAULT_ZIP_LIMITS
): ValidatedZipResult => {
  if (bytes.length < 22) {
    return { ok: false, code: 'invalid-zip', message: 'קובץ ה-ZIP קטוע או אינו תקין.' };
  }
  if (bytes.length > limits.maxArchiveBytes) {
    return {
      ok: false,
      code: 'archive-too-large',
      message: `קובץ הגיבוי גדול מדי (מעל ${formatMb(limits.maxArchiveBytes)}).`,
    };
  }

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
  if (eocdOffset < 0) {
    return { ok: false, code: 'invalid-zip', message: 'קובץ ה-ZIP אינו תקין.' };
  }

  const entryCount = view.getUint16(eocdOffset + 10, true);
  const centralSize = view.getUint32(eocdOffset + 12, true);
  const centralOffset = view.getUint32(eocdOffset + 16, true);

  if (entryCount === 0) {
    return { ok: false, code: 'invalid-zip', message: 'קובץ הגיבוי ריק.' };
  }
  if (entryCount > limits.maxEntries) {
    return {
      ok: false,
      code: 'too-many-entries',
      message: `קובץ הגיבוי מכיל יותר מדי קבצים (מעל ${limits.maxEntries}).`,
    };
  }
  if (centralOffset + centralSize > eocdOffset) {
    return { ok: false, code: 'invalid-zip', message: 'מבנה קובץ ה-ZIP אינו תקין.' };
  }

  let backupJsonText: string | null = null;
  const photosByPath = new Map<string, string>();
  const photosById = new Map<string, string>();
  let totalDecodedBytes = 0;
  let cursor = centralOffset;

  for (let i = 0; i < entryCount; i++) {
    if (cursor + 46 > centralOffset + centralSize) {
      return { ok: false, code: 'invalid-zip', message: 'מבנה קובץ ה-ZIP קטוע.' };
    }
    if (view.getUint32(cursor, true) !== ZIP_CENTRAL_HEADER_SIG) {
      return { ok: false, code: 'invalid-zip', message: 'כותרת קובץ ה-ZIP אינה תקינה.' };
    }

    const method = view.getUint16(cursor + 10, true);
    const expectedCrc = view.getUint32(cursor + 16, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    // Security: strictly reject compressed entries (blocks zip bombs) and size mismatches.
    if (method !== ZIP_METHOD_STORE || compressedSize !== uncompressedSize) {
      return {
        ok: false,
        code: 'compressed-entry',
        message: 'קובץ ה-ZIP מכיל קבצים דחוסים או שלא נוצר ישירות מתוך טעימלי.',
      };
    }
    if (cursor + 46 + nameLen + extraLen + commentLen > centralOffset + centralSize) {
      return { ok: false, code: 'invalid-zip', message: 'מבנה קובץ ה-ZIP אינו תקין.' };
    }

    let path: string;
    try {
      path = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    } catch {
      return { ok: false, code: 'invalid-path', message: 'שם קובץ לא תקין בתוך ארכיון ה-ZIP.' };
    }
    cursor += 46 + nameLen + extraLen + commentLen;

    // Security: strict allowlist of allowed file paths (blocks zip-slip and unexpected files).
    const isJson = path === 'backup.json';
    const photoMatch = ALLOWED_PHOTO_PATH_REGEX.exec(path);
    if (!isJson && !photoMatch) {
      return {
        ok: false,
        code: 'invalid-path',
        message: 'נמצא קובץ או נתיב לא מורשה בתוך ארכיון ה-ZIP.',
      };
    }

    if (isJson && uncompressedSize > limits.maxJsonBytes) {
      return {
        ok: false,
        code: 'json-too-large',
        message: 'קובץ הנתונים בתוך הגיבוי גדול מדי.',
      };
    }
    if (!isJson && uncompressedSize > limits.maxPhotoBytes) {
      return {
        ok: false,
        code: 'photo-too-large',
        message: 'אחת התמונות בתוך הגיבוי חורגת מהגודל המותר.',
      };
    }

    totalDecodedBytes += uncompressedSize;
    if (totalDecodedBytes > limits.maxArchiveBytes) {
      return {
        ok: false,
        code: 'archive-too-large',
        message: `תוכן הגיבוי חורג ממגבלת הגודל (${formatMb(limits.maxArchiveBytes)}).`,
      };
    }

    // Verify matching Local File Header
    if (localHeaderOffset + 30 > centralOffset) {
      return { ok: false, code: 'invalid-zip', message: 'מבנה קובץ ה-ZIP אינו תקין.' };
    }
    if (view.getUint32(localHeaderOffset, true) !== ZIP_LOCAL_HEADER_SIG) {
      return { ok: false, code: 'invalid-zip', message: 'מבנה קובץ ה-ZIP אינו תקין.' };
    }
    const localMethod = view.getUint16(localHeaderOffset + 8, true);
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    if (localMethod !== ZIP_METHOD_STORE) {
      return {
        ok: false,
        code: 'compressed-entry',
        message: 'קובץ ה-ZIP מכיל קבצים דחוסים או שלא נוצר ישירות מתוך טעימלי.',
      };
    }

    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + uncompressedSize;
    if (dataEnd > centralOffset) {
      return { ok: false, code: 'invalid-zip', message: 'מבנה קובץ ה-ZIP קטוע.' };
    }

    const entryData = bytes.subarray(dataStart, dataEnd);
    if (crc32(entryData) !== expectedCrc) {
      return {
        ok: false,
        code: 'crc-mismatch',
        message: 'קובץ הגיבוי פגום (אימות תקינות CRC נכשל).',
      };
    }

    if (isJson) {
      if (backupJsonText !== null) {
        return { ok: false, code: 'invalid-zip', message: 'קובץ הגיבוי מכיל נתונים כפולים.' };
      }
      try {
        backupJsonText = decoder.decode(entryData);
      } catch {
        return { ok: false, code: 'invalid-data', message: 'קובץ הנתונים בתוך הגיבוי פגום.' };
      }
    } else if (photoMatch) {
      const id = photoMatch[1];
      const ext = photoMatch[2];
      const dataUrl = `data:${mimeFromExt(ext)};base64,${bytesToBase64(entryData)}`;
      if (!isSafeImageDataUrl(dataUrl)) {
        return { ok: false, code: 'invalid-data', message: 'תמונה בתוך קובץ הגיבוי אינה תקינה.' };
      }
      photosByPath.set(path, dataUrl);
      photosById.set(id, dataUrl);
    }
  }

  if (!backupJsonText) {
    return { ok: false, code: 'invalid-data', message: 'קובץ הגיבוי אינו מכיל נתוני טעימלי (backup.json חסר).' };
  }
  return { ok: true, backupJsonText, photosByPath, photosById };
};

export const readValidatedBackupZip = (
  bytes: Uint8Array,
  limits: ZipBackupLimits = DEFAULT_ZIP_LIMITS
): { backupJsonText: string; photosByPath: Map<string, string>; photosById: Map<string, string> } | null => {
  const res = readValidatedBackupZipDetailed(bytes, limits);
  if (!res.ok || !res.backupJsonText || !res.photosByPath || !res.photosById) return null;
  return {
    backupJsonText: res.backupJsonText,
    photosByPath: res.photosByPath,
    photosById: res.photosById,
  };
};

/**
 * Parses and sanitizes EITHER a TeimaLI ZIP backup archive (`PK\x03\x04`) OR a legacy
 * UTF-8 JSON backup file, returning either sanitized profiles or an explicit Hebrew error.
 */
export const parseBackupBytesDetailed = (
  bytes: Uint8Array,
  initialFoods: FoodItem[],
  limits: ZipBackupLimits = DEFAULT_ZIP_LIMITS
): ParseBackupResult => {
  const isZip =
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;

  if (!isZip) {
    if (bytes.length > limits.maxJsonBytes) {
      return {
        ok: false,
        code: 'json-too-large',
        message: 'קובץ ה-JSON גדול מדי (מעל 8MB). השתמשו בגיבוי ZIP לתמונות רבות.',
      };
    }
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      const parsed = parseAndSanitizeBackup(text, initialFoods);
      if (!parsed) {
        return {
          ok: false,
          code: 'invalid-data',
          message: 'קובץ הגיבוי אינו בפורמט תקין של טעימלי.',
        };
      }
      return { ok: true, ...parsed };
    } catch {
      return {
        ok: false,
        code: 'invalid-data',
        message: 'לא ניתן לפענח את קובץ הגיבוי. ודאו שזהו קובץ .zip או .json תקין של טעימלי.',
      };
    }
  }

  const zip = readValidatedBackupZipDetailed(bytes, limits);
  if (!zip.ok || !zip.backupJsonText || !zip.photosByPath || !zip.photosById) {
    return { ok: false, code: zip.code ?? 'invalid-zip', message: zip.message ?? 'קובץ ה-ZIP אינו תקין.' };
  }

  const base = parseAndSanitizeBackup(zip.backupJsonText, initialFoods);
  if (!base) {
    return {
      ok: false,
      code: 'invalid-data',
      message: 'נתוני הפרופילים בתוך הגיבוי אינם תקינים.',
    };
  }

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

  return { ok: true, profiles: hydratedProfiles, activeProfileId: base.activeProfileId };
};

export const parseBackupBytes = (
  bytes: Uint8Array,
  initialFoods: FoodItem[],
  limits: ZipBackupLimits = DEFAULT_ZIP_LIMITS
): { profiles: Profile[]; activeProfileId: string } | null => {
  const res = parseBackupBytesDetailed(bytes, initialFoods, limits);
  return res.ok && res.profiles && res.activeProfileId
    ? { profiles: res.profiles, activeProfileId: res.activeProfileId }
    : null;
};

/**
 * When restoring a backup on the same device (e.g. a partial ZIP whose oldest photos
 * were omitted by the size/entry cap), preserves existing local attempt photos for
 * any restored `attemptId` whose backup entry carries no photo.
 */
export const preserveLocalPhotosOnRestore = (
  restoredProfiles: Profile[],
  currentProfiles: Profile[]
): Profile[] => {
  const localPhotoByAttemptId = new Map<string, string>();
  for (const profile of currentProfiles) {
    for (const food of profile.foods) {
      for (const attempt of food.attempts) {
        if (attempt.photo) localPhotoByAttemptId.set(attempt.id, attempt.photo);
      }
    }
  }
  if (localPhotoByAttemptId.size === 0) return restoredProfiles;

  return restoredProfiles.map(profile => ({
    ...profile,
    foods: profile.foods.map(food => ({
      ...food,
      attempts: food.attempts.map(attempt => {
        if (attempt.photo) return attempt;
        const localPhoto = localPhotoByAttemptId.get(attempt.id);
        return localPhoto && isSafeImageDataUrl(localPhoto) ? { ...attempt, photo: localPhoto } : attempt;
      }),
    })),
  }));
};
