import { notifications } from "@mantine/notifications";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { setupVitestDomGlobals } from "./setupVitestDomGlobals";

// Shared DOM workers run with `isolate: false` and `RTL_SKIP_AUTO_CLEANUP=1`
// (set by `vitestReusableHappyDomEnv.mjs`), so this setup file registers
// React's `act` flag and cleanup hooks directly for every test file.
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
setupVitestDomGlobals();

beforeEach(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  notifications.clean();
  notifications.cleanQueue();
  cleanup();
  vi.useRealTimers();
});
