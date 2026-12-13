/**
 * Hands a generated file (report, backup, spreadsheet) to the parent.
 * - In the app: saves it to the cache and opens the system share sheet
 *   (WhatsApp, email, Files, print…), because app web views cannot download.
 * - On the web: downloads it.
 */
import { isNativeApp } from './platform';

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('read-failed'));
    reader.readAsDataURL(blob);
  });

/** Decodes a data: URL without fetch (the page's CSP does not allow fetching data: URLs). */
export const dataUrlToBlob = (dataUrl: string): Blob => {
  const [head, data] = dataUrl.split(',', 2);
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'application/octet-stream';
  const binary = atob(data ?? '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
};

/** Keeps letters of any language, digits, spaces, dots, dashes and underscores. */
export const safeFileName = (name: string): string =>
  name.replace(/[^\p{L}\p{N} ._-]+/gu, '_').replace(/\s+/g, ' ').trim().slice(0, 120) || 'teimali';

const downloadInBrowser = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

/** Returns false if the parent cancelled the share sheet or saving failed. */
export const deliverFile = async (blob: Blob, fileName: string, title: string): Promise<boolean> => {
  const name = safeFileName(fileName);
  if (!isNativeApp()) {
    downloadInBrowser(blob, name);
    return true;
  }
  try {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share'),
    ]);
    const written = await Filesystem.writeFile({
      path: name,
      data: await blobToBase64(blob),
      directory: Directory.Cache,
    });
    await Share.share({ title, files: [written.uri], dialogTitle: title });
    return true;
  } catch (err) {
    // Closing the share sheet rejects too; that is not an error for the parent.
    const message = err instanceof Error ? err.message : String(err);
    if (/cancel/i.test(message)) return false;
    console.warn('Sharing the file failed', err);
    return false;
  }
};
