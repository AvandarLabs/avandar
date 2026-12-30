import { clearSavedAppCopy } from "@/lib/offline/clearSavedAppCopy/clearSavedAppCopy";

const CLEANUP_WAIT_TIMEOUT_MS = 10_000;

/**
 * Waits for removal of the saved app, with a limit for stalled browser APIs.
 * Reload flows can recheck connectivity before proceeding after a timeout.
 */
export async function waitForCleanup(): Promise<boolean> {
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  try {
    await Promise.race([
      clearSavedAppCopy(controller.signal),
      new Promise<void>((resolve) => {
        timeout = setTimeout(() => {
          timedOut = true;
          controller.abort();
          resolve();
        }, CLEANUP_WAIT_TIMEOUT_MS);
      }),
    ]);
    return !timedOut;
  } finally {
    clearTimeout(timeout);
  }
}

