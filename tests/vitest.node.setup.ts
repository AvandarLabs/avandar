import { i18n } from "@lingui/core";
import { afterEach, expect, vi } from "vitest";
import { expectToHaveSameMembers } from "./expectToHaveSameMembers";

// Activate the Lingui singleton with an empty English catalog so any Node test
// calling `i18n._(...)` resolves message ids without loading a real catalog.
i18n.loadAndActivate({ locale: "en", messages: {} });

expect.extend({
  toHaveSameMembers: expectToHaveSameMembers,
});

afterEach(() => {
  vi.useRealTimers();
});

// When a `.ts` test opts into a DOM environment via `// @vitest-environment`,
// load the DOM matchers, Testing Library cleanup, and browser shims on demand.
if (typeof window !== "undefined") {
  await import("./vitest.setup");
}
