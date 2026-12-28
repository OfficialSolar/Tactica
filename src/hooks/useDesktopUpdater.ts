import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Update } from '@tauri-apps/plugin-updater';

export type DesktopUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'ready-to-restart'
  | 'error';

export interface DesktopUpdaterState {
  isDesktop: boolean;
  status: DesktopUpdateStatus;
  currentVersion: string | null;
  availableVersion: string | null;
  releaseNotes: string | null;
  downloadedBytes: number;
  totalBytes: number | null;
  errorMessage: string | null;
  lastCheckedAt: string | null;
  bannerDismissed: boolean;
  checkForUpdates: (options?: { silent?: boolean }) => Promise<void>;
  downloadAndInstall: () => Promise<void>;
  restartApp: () => Promise<void>;
  dismissBanner: () => void;
}

const LAST_CHECKED_KEY = 'tactica_updater_last_checked';
const STARTUP_CHECK_DELAY_MS = 4000;

export function isTauriDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    Boolean((globalThis as { isTauri?: unknown }).isTauri) ||
    '__TAURI_INTERNALS__' in window
  );
}

function isWindowsPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /win/i.test(navigator.userAgent);
}

function loadLastChecked(): string | null {
  try {
    return localStorage.getItem(LAST_CHECKED_KEY);
  } catch {
    return null;
  }
}

function saveLastChecked(iso: string): void {
  try {
    localStorage.setItem(LAST_CHECKED_KEY, iso);
  } catch {
    // Ignore storage errors
  }
}

function formatUpdaterError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/pubkey|public key|signature/i.test(raw)) {
    return 'Update signing key is not configured in this build yet.';
  }
  if (/404|not found/i.test(raw)) {
    return 'No published update manifest found yet.';
  }
  if (/network|connect|dns|timed out|timeout|offline|fetch/i.test(raw)) {
    return 'Could not reach the update server. Check your internet connection.';
  }
  return raw || 'Failed to check for updates.';
}

export function useDesktopUpdater(): DesktopUpdaterState {
  const isDesktop = isTauriDesktop();
  const [status, setStatus] = useState<DesktopUpdateStatus>('idle');
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [releaseNotes, setReleaseNotes] = useState<string | null>(null);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(() =>
    isDesktop ? loadLastChecked() : null
  );
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const pendingUpdateRef = useRef<Update | null>(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);

  const closePendingUpdate = useCallback(async () => {
    const existing = pendingUpdateRef.current;
    pendingUpdateRef.current = null;
    if (existing) {
      try {
        await existing.close();
      } catch {
        // Ignore cleanup errors
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void closePendingUpdate();
    };
  }, [closePendingUpdate]);

  useEffect(() => {
    if (!isDesktop) return;
    let active = true;
    void (async () => {
      try {
        const { getVersion } = await import('@tauri-apps/api/app');
        const v = await getVersion();
        if (active && mountedRef.current) {
          setCurrentVersion(v);
        }
      } catch {
        // Ignore outside Tauri runtime
      }
    })();
    return () => {
      active = false;
    };
  }, [isDesktop]);

  const checkForUpdates = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!isDesktop || busyRef.current) return;
      busyRef.current = true;

      if (!silent) {
        setStatus('checking');
        setErrorMessage(null);
      }

      try {
        const { check } = await import('@tauri-apps/plugin-updater');
        const update = await check({ timeout: 15000 });
        if (!mountedRef.current) {
          if (update) {
            try {
              await update.close();
            } catch {
              // Ignore
            }
          }
          return;
        }

        const nowIso = new Date().toISOString();
        setLastCheckedAt(nowIso);
        saveLastChecked(nowIso);

        if (update) {
          await closePendingUpdate();
          pendingUpdateRef.current = update;
          setCurrentVersion(update.currentVersion);
          setAvailableVersion(update.version);
          setReleaseNotes(update.body?.trim() || null);
          setDownloadedBytes(0);
          setTotalBytes(null);
          setErrorMessage(null);
          setBannerDismissed(false);
          setStatus('available');
        } else {
          await closePendingUpdate();
          setAvailableVersion(null);
          setReleaseNotes(null);
          setErrorMessage(null);
          if (!silent) {
            setStatus('up-to-date');
          }
        }
      } catch (err) {
        if (!mountedRef.current) return;
        // Tactica is offline-first: fail quietly on background startup checks
        if (!silent) {
          setErrorMessage(formatUpdaterError(err));
          setStatus('error');
        }
      } finally {
        busyRef.current = false;
      }
    },
    [isDesktop, closePendingUpdate]
  );

  // Silent non-blocking check shortly after desktop startup
  useEffect(() => {
    if (!isDesktop) return;
    const timer = window.setTimeout(() => {
      void checkForUpdates({ silent: true });
    }, STARTUP_CHECK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [isDesktop, checkForUpdates]);

  const downloadAndInstall = useCallback(async () => {
    if (!isDesktop || busyRef.current) return;
    const update = pendingUpdateRef.current;
    if (!update) return;

    busyRef.current = true;
    setStatus('downloading');
    setErrorMessage(null);
    setDownloadedBytes(0);
    setTotalBytes(null);
    setBannerDismissed(false);

    let accumulated = 0;
    try {
      await update.download((event) => {
        if (!mountedRef.current) return;
        if (event.event === 'Started') {
          setTotalBytes(event.data.contentLength ?? null);
        } else if (event.event === 'Progress') {
          accumulated += event.data.chunkLength;
          setDownloadedBytes(accumulated);
        }
      });

      // On Windows, install() launches the passive NSIS installer and exits the app
      await update.install({ restartAfterInstall: true });
      await closePendingUpdate();

      if (mountedRef.current && !isWindowsPlatform()) {
        setStatus('ready-to-restart');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorMessage(formatUpdaterError(err));
      setStatus('error');
    } finally {
      busyRef.current = false;
    }
  }, [isDesktop, closePendingUpdate]);

  const restartApp = useCallback(async () => {
    if (!isDesktop) return;
    try {
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    } catch (err) {
      if (mountedRef.current) {
        setErrorMessage(formatUpdaterError(err));
        setStatus('error');
      }
    }
  }, [isDesktop]);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
  }, []);

  return useMemo(
    () => ({
      isDesktop,
      status,
      currentVersion,
      availableVersion,
      releaseNotes,
      downloadedBytes,
      totalBytes,
      errorMessage,
      lastCheckedAt,
      bannerDismissed,
      checkForUpdates,
      downloadAndInstall,
      restartApp,
      dismissBanner,
    }),
    [
      isDesktop,
      status,
      currentVersion,
      availableVersion,
      releaseNotes,
      downloadedBytes,
      totalBytes,
      errorMessage,
      lastCheckedAt,
      bannerDismissed,
      checkForUpdates,
      downloadAndInstall,
      restartApp,
      dismissBanner,
    ]
  );
}
