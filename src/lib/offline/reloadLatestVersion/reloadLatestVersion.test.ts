/** Reloading preserves the offline copy unless a fresh app can be reached. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { reloadLatestVersion } from "./reloadLatestVersion";

const mocks = vi.hoisted(() => {
  return { reachable: vi.fn(), cleanup: vi.fn() };
});
vi.mock("@/lib/offline/AppUpdateWait/isAppReachable", () => {
  return {
    isAppReachable: mocks.reachable,
  };
});
vi.mock("@/lib/offline/AppUpdateWait/waitForCleanup", () => {
  return {
    waitForCleanup: mocks.cleanup,
  };
});
const reload = vi.fn();
beforeEach(() => {
  vi.stubGlobal("window", { location: { reload } });
  mocks.reachable.mockReset().mockResolvedValue(true);
  mocks.cleanup.mockReset().mockResolvedValue(true);
  reload.mockClear();
});
afterEach(() => {
  return vi.unstubAllGlobals();
});
it("keeps every saved file and stays here when offline", async () => {
  mocks.reachable.mockResolvedValue(false);
  expect(await reloadLatestVersion()).toBe("no_connection");
  expect(mocks.cleanup).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
});
it("cleans the saved app before reloading a reachable server", async () => {
  expect(await reloadLatestVersion()).toBe("reloading");
  expect(mocks.cleanup).toHaveBeenCalledOnce();
  expect(reload).toHaveBeenCalledOnce();
});
it.each([true, false])(
  "checks reachability again after cleanup times out (connected: %s)",
  async (connected) => {
    mocks.cleanup.mockResolvedValue(false);
    mocks.reachable
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(connected);
    expect(await reloadLatestVersion()).toBe(
      connected ? "reloading" : "no_connection",
    );
    expect(mocks.reachable).toHaveBeenCalledTimes(2);
    expect(reload).toHaveBeenCalledTimes(connected ? 1 : 0);
  },
);
