import { isTauriDesktop } from '../hooks/useDesktopUpdater';

export const STOCKFISH_FULL_EXPECTED_BYTES = 99_169_054;
export const STOCKFISH_FULL_VERSION = '19.0.2';
export const STOCKFISH_FULL_SHA256 =
  '991bede2f253ebb08ff01fcc48270f4b9c8e66b12d5bd5f8d6f52eb3e3b3a740';

const BASE_URL = (import.meta as unknown as { env?: { BASE_URL?: string; DEV?: boolean } }).env?.BASE_URL ?? '/';
const IS_DEV = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);

const WEB_PROD_WASM_URL =
  'https://unpkg.com/stockfish@19.0.2/bin/stockfish-19-single.wasm';
const OPFS_DIR_NAME = 'tactica-engines';
const OPFS_FILE_NAME = 'stockfish-19-single.wasm';
const IDB_NAME = 'tactica_engine_cache_v1';
const IDB_STORE = 'files';
const IDB_KEY = 'stockfish-19-single.wasm';

export interface EngineCacheInfo {
  installed: boolean;
  bytes: number;
  version: string;
  expectedBytes: number;
  downloading?: boolean;
}

export interface EngineDownloadProgress {
  loaded: number;
  total: number;
  percent: number;
}

export class EngineNotDownloadedError extends Error {
  constructor() {
    super('Stockfish 19 Full has not been downloaded yet.');
    this.name = 'EngineNotDownloadedError';
  }
}

export class EngineDownloadCancelledError extends Error {
  constructor() {
    super('Download cancelled.');
    this.name = 'EngineDownloadCancelledError';
  }
}

const listeners = new Set<() => void>();
let activeBlobUrl: string | null = null;
let activeWebAbort: AbortController | null = null;

function notifyListeners(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  }
}

export function subscribeEngineCacheChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function formatBytesMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getWebWasmSourceUrl(): string {
  if (IS_DEV) {
    const base = BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`;
    return `${base}stockfish/stockfish-19-single.wasm`;
  }
  return WEB_PROD_WASM_URL;
}

function toHexLower(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

async function verifySha256IfSupported(bytes: Uint8Array): Promise<void> {
  if (typeof crypto === 'undefined' || !crypto.subtle?.digest) return;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digestBuf = await crypto.subtle.digest('SHA-256', copy.buffer);
  const hex = toHexLower(digestBuf);
  if (hex !== STOCKFISH_FULL_SHA256) {
    throw new Error(`Downloaded engine failed SHA-256 verification (got ${hex.slice(0, 12)}...).`);
  }
}

// ==================== OPFS helpers (with graceful fallback) ====================

function hasOpfs(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.storage?.getDirectory === 'function'
  );
}

async function getOpfsDir(create: boolean): Promise<FileSystemDirectoryHandle | null> {
  if (!hasOpfs()) return null;
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(OPFS_DIR_NAME, { create });
  } catch {
    return null;
  }
}

async function opfsStat(): Promise<number | null> {
  const dir = await getOpfsDir(false);
  if (!dir) return null;
  try {
    const handle = await dir.getFileHandle(OPFS_FILE_NAME, { create: false });
    const file = await handle.getFile();
    return file.size > 0 ? file.size : null;
  } catch {
    return null;
  }
}

async function opfsWrite(bytes: Uint8Array): Promise<boolean> {
  const dir = await getOpfsDir(true);
  if (!dir) return false;
  try {
    const handle = await dir.getFileHandle(OPFS_FILE_NAME, { create: true });
    if (typeof handle.createWritable !== 'function') return false;
    const writable = await handle.createWritable();
    await writable.write(bytes as unknown as BufferSource);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

async function opfsReadBlob(): Promise<Blob | null> {
  const dir = await getOpfsDir(false);
  if (!dir) return null;
  try {
    const handle = await dir.getFileHandle(OPFS_FILE_NAME, { create: false });
    const file = await handle.getFile();
    if (file.size <= 0) return null;
    return new Blob([file], { type: 'application/wasm' });
  } catch {
    return null;
  }
}

async function opfsDelete(): Promise<void> {
  const dir = await getOpfsDir(false);
  if (!dir) return;
  try {
    await dir.removeEntry(OPFS_FILE_NAME);
  } catch {
    // Entry may not exist
  }
}

// ==================== IndexedDB fallback helpers ====================

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbStat(): Promise<number | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        const val = req.result;
        if (val instanceof Blob) resolve(val.size > 0 ? val.size : null);
        else if (val instanceof ArrayBuffer) resolve(val.byteLength > 0 ? val.byteLength : null);
        else resolve(null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbWrite(bytes: Uint8Array): Promise<boolean> {
  const db = await openIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/wasm' });
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbReadBlob(): Promise<Blob | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        const val = req.result;
        if (val instanceof Blob && val.size > 0) {
          resolve(new Blob([val], { type: 'application/wasm' }));
        } else if (val instanceof ArrayBuffer && val.byteLength > 0) {
          resolve(new Blob([val], { type: 'application/wasm' }));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbDelete(): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

// ==================== Public API ====================

export function revokeFullEngineBlobUrl(): void {
  if (activeBlobUrl) {
    try {
      URL.revokeObjectURL(activeBlobUrl);
    } catch {
      // Ignore revoke errors
    }
    activeBlobUrl = null;
  }
}

export async function getEngineCacheInfo(): Promise<EngineCacheInfo> {
  if (isTauriDesktop()) {
    const { invoke } = await import('@tauri-apps/api/core');
    const status = await invoke<{
      installed: boolean;
      bytes: number;
      version: string;
      expectedBytes: number;
      downloading: boolean;
    }>('get_stockfish_full_status');
    return {
      installed: Boolean(status.installed),
      bytes: status.bytes ?? 0,
      version: status.version || STOCKFISH_FULL_VERSION,
      expectedBytes: status.expectedBytes || STOCKFISH_FULL_EXPECTED_BYTES,
      downloading: Boolean(status.downloading),
    };
  }

  const opfsBytes = await opfsStat();
  if (opfsBytes !== null) {
    return {
      installed: true,
      bytes: opfsBytes,
      version: STOCKFISH_FULL_VERSION,
      expectedBytes: STOCKFISH_FULL_EXPECTED_BYTES,
    };
  }

  const idbBytes = await idbStat();
  if (idbBytes !== null) {
    return {
      installed: true,
      bytes: idbBytes,
      version: STOCKFISH_FULL_VERSION,
      expectedBytes: STOCKFISH_FULL_EXPECTED_BYTES,
    };
  }

  return {
    installed: false,
    bytes: 0,
    version: STOCKFISH_FULL_VERSION,
    expectedBytes: STOCKFISH_FULL_EXPECTED_BYTES,
  };
}

export async function isFullEngineCached(): Promise<boolean> {
  try {
    const info = await getEngineCacheInfo();
    return info.installed;
  } catch {
    return false;
  }
}

export async function getFullEngineWasmBlobUrl(): Promise<string | null> {
  let blob: Blob | null = null;

  if (isTauriDesktop()) {
    const info = await getEngineCacheInfo();
    if (!info.installed) return null;
    const { invoke } = await import('@tauri-apps/api/core');
    const buf = await invoke<ArrayBuffer>('read_stockfish_full_wasm');
    if (!buf || buf.byteLength === 0) return null;
    blob = new Blob([buf], { type: 'application/wasm' });
  } else {
    blob = (await opfsReadBlob()) ?? (await idbReadBlob());
    if (!blob) return null;
  }

  revokeFullEngineBlobUrl();
  activeBlobUrl = URL.createObjectURL(blob);
  return activeBlobUrl;
}

export async function cancelFullEngineDownload(): Promise<void> {
  if (isTauriDesktop()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('cancel_stockfish_full_download');
    } catch {
      // Ignore cancel errors
    }
    return;
  }
  activeWebAbort?.abort();
}

export async function downloadFullEngine(
  onProgress?: (progress: EngineDownloadProgress) => void,
  signal?: AbortSignal
): Promise<EngineCacheInfo> {
  if (isTauriDesktop()) {
    const { invoke } = await import('@tauri-apps/api/core');
    const { listen } = await import('@tauri-apps/api/event');

    const unlisten = await listen<{ loaded: number; total: number }>(
      'stockfish-download-progress',
      (event) => {
        const loaded = Math.max(0, event.payload?.loaded ?? 0);
        const total = Math.max(1, event.payload?.total ?? STOCKFISH_FULL_EXPECTED_BYTES);
        onProgress?.({
          loaded,
          total,
          percent: Math.min(100, Math.round((loaded / total) * 100)),
        });
      }
    );

    const onAbort = () => {
      void invoke('cancel_stockfish_full_download').catch(() => undefined);
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      if (signal?.aborted) throw new EngineDownloadCancelledError();
      const status = await invoke<{
        installed: boolean;
        bytes: number;
        version: string;
        expectedBytes: number;
        downloading: boolean;
      }>('download_stockfish_full');
      revokeFullEngineBlobUrl();
      notifyListeners();
      return {
        installed: Boolean(status.installed),
        bytes: status.bytes ?? 0,
        version: status.version || STOCKFISH_FULL_VERSION,
        expectedBytes: status.expectedBytes || STOCKFISH_FULL_EXPECTED_BYTES,
        downloading: false,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/cancel/i.test(msg)) {
        throw new EngineDownloadCancelledError();
      }
      throw new Error(msg || 'Failed to download Stockfish 19 Full.');
    } finally {
      signal?.removeEventListener('abort', onAbort);
      unlisten();
    }
  }

  // Web / PWA streaming download + SHA-256 verification + OPFS/IndexedDB storage
  const controller = new AbortController();
  activeWebAbort = controller;
  const forwardAbort = () => controller.abort();
  signal?.addEventListener('abort', forwardAbort, { once: true });

  try {
    if (signal?.aborted) throw new EngineDownloadCancelledError();
    const res = await fetch(getWebWasmSourceUrl(), { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Download failed (HTTP ${res.status}).`);
    }

    const headerLen = Number(res.headers.get('content-length') || 0);
    const total =
      Number.isFinite(headerLen) && headerLen > 0 ? headerLen : STOCKFISH_FULL_EXPECTED_BYTES;

    let bytes: Uint8Array;
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;
      let lastEmit = 0;
      onProgress?.({ loaded: 0, total, percent: 0 });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loaded += value.byteLength;
          const now = Date.now();
          if (now - lastEmit >= 60 || loaded >= total) {
            lastEmit = now;
            onProgress?.({
              loaded,
              total: Math.max(total, loaded),
              percent: Math.min(100, Math.round((loaded / Math.max(total, loaded)) * 100)),
            });
          }
        }
      }

      bytes = new Uint8Array(loaded);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
    } else {
      const buf = await res.arrayBuffer();
      bytes = new Uint8Array(buf);
      onProgress?.({ loaded: bytes.byteLength, total: bytes.byteLength, percent: 100 });
    }

    await verifySha256IfSupported(bytes);

    const storedInOpfs = await opfsWrite(bytes);
    if (!storedInOpfs) {
      const storedInIdb = await idbWrite(bytes);
      if (!storedInIdb) {
        throw new Error('Could not persist Stockfish 19 Full in local browser storage.');
      }
    }

    revokeFullEngineBlobUrl();
    notifyListeners();
    return {
      installed: true,
      bytes: bytes.byteLength,
      version: STOCKFISH_FULL_VERSION,
      expectedBytes: STOCKFISH_FULL_EXPECTED_BYTES,
    };
  } catch (err) {
    if (
      controller.signal.aborted ||
      (err instanceof DOMException && err.name === 'AbortError')
    ) {
      throw new EngineDownloadCancelledError();
    }
    throw err instanceof Error ? err : new Error(String(err));
  } finally {
    signal?.removeEventListener('abort', forwardAbort);
    if (activeWebAbort === controller) {
      activeWebAbort = null;
    }
  }
}

export async function clearFullEngineCache(): Promise<void> {
  revokeFullEngineBlobUrl();
  if (isTauriDesktop()) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('delete_stockfish_full');
  } else {
    await Promise.all([opfsDelete(), idbDelete()]);
  }
  notifyListeners();
}
