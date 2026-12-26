import { isIpcBridgeAvailable } from "$/platform/ipc/client.ts";
import { isElectrobunPage } from "$/platform/isElectrobunPage/isElectrobunPage.ts";
import { isDesktop } from "$/platform/isDesktop.ts";
import type { Platform } from "$/platform/types/Platform.types.ts";

const POLL_INTERVAL_MS = 25;

/**
 * The shell publishes the marker and the bridge on the page's `load` event,
 * which waits for every module script, so a cold development server can take
 * many seconds to get there.
 */
const READY_TIMEOUT_MS = 30_000;

/**
 * Tells which platform hosts the page, once that platform can be used. On web
 * it resolves without waiting. In the desktop shell it resolves only when both
 * the platform marker and the IPC bridge exist, and rejects if they do not
 * appear in time.
 *
 * Use it instead of `isDesktop()` for work that can start while the page is
 * still loading and must not treat a loading desktop page as web, such as
 * choosing between the local SQLite mirror and Supabase REST.
 *
 * @returns The platform, ready to use.
 */
export async function waitForPlatform(): Promise<Platform> {
  if (!isDesktop() && !isElectrobunPage()) {
    return "web";
  }

  const deadline = Date.now() + READY_TIMEOUT_MS;
  const waitUntilReady = async (): Promise<void> => {
    // The marker and the bridge arrive in separate injected scripts, so
    // neither one implies the other.
    if (isDesktop() && isIpcBridgeAvailable()) {
      return;
    }
    if (Date.now() >= deadline) {
      throw new Error(
        "The desktop app did not finish starting: its platform marker or IPC bridge is missing",
      );
    }
    await new Promise<void>((resolve) => {
      setTimeout(resolve, POLL_INTERVAL_MS);
    });
    return await waitUntilReady();
  };

  await waitUntilReady();
  return "desktop";
}
