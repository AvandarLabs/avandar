import { isIpcBridgeAvailable } from "$/platform/ipc/client.ts";
import { isDesktop } from "$/platform/isDesktop.ts";
import type { Platform } from "$/platform/types/Platform.types.ts";

const POLL_INTERVAL_MS = 25;

/**
 * The shell publishes the marker and the bridge on the page's `load` event,
 * which waits for every module script, so a cold development server can take
 * many seconds to get there.
 */
const READY_TIMEOUT_MS = 30_000;

function _createAbortError(): Error {
  return new DOMException("Platform wait aborted.", "AbortError");
}

/**
 * Whether Electrobun hosts this page, including before `isDesktop()` is true.
 *
 * Electrobun's own preload assigns `window.__electrobunWebviewId`, a plain
 * counter, in the page main world at document start. It is therefore set
 * before any page script runs, on every navigation and reload.
 */
function _isElectrobunPage(): boolean {
  const { window: pageWindow } = globalThis as {
    window?: { __electrobunWebviewId?: number };
  };
  return pageWindow?.__electrobunWebviewId !== undefined;
}

function _sleep(options: { ms: number; signal?: AbortSignal }): Promise<void> {
  const { ms, signal } = options;
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(_createAbortError());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(_createAbortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Reports whether the current page runs inside the desktop shell, including
 * while Electrobun is still loading before the `data-ava-platform` marker is
 * injected.
 *
 * Use this for early service and auth selection, for example when choosing
 * platform services or an auth provider at startup, so a loading desktop host
 * never falls back to browser-only web services.
 */
export function isDesktopHost(): boolean {
  return isDesktop() || _isElectrobunPage();
}

/**
 * Tells which platform hosts the page, once that platform can be used. On web
 * it resolves without waiting. In the desktop shell it resolves only when both
 * the platform marker and the IPC bridge exist, and rejects if they do not
 * appear in time or if `signal` aborts.
 *
 * Use it instead of `isDesktop()` for work that can start while the page is
 * still loading and must not treat a loading desktop page as web, such as
 * choosing between desktop IPC and Supabase REST.
 *
 * @param signal - Optional abort signal to cancel pending readiness polling.
 * @returns The platform, ready to use.
 */
export async function waitForPlatform(signal?: AbortSignal): Promise<Platform> {
  if (signal?.aborted) {
    throw _createAbortError();
  }
  if (!isDesktopHost()) {
    return "web";
  }

  const deadline = Date.now() + READY_TIMEOUT_MS;
  const waitUntilReady = async (): Promise<void> => {
    if (signal?.aborted) {
      throw _createAbortError();
    }
    // The marker and the bridge arrive in separate injected scripts, so
    // neither one implies the other.
    if (isDesktop() && isIpcBridgeAvailable()) {
      return;
    }
    if (Date.now() >= deadline) {
      throw new Error(
        "The desktop app did not finish starting: platform marker or IPC bridge is missing",
      );
    }
    await _sleep({ ms: POLL_INTERVAL_MS, signal });
    return await waitUntilReady();
  };

  await waitUntilReady();
  return "desktop";
}
