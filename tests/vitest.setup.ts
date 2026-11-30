import { i18n } from "@lingui/core";
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, expect } from "vitest";
import { expectToHaveSameMembers } from "./expectToHaveSameMembers";

// Activate the Lingui singleton with an empty English catalog so any test
// that mounts a component using `t`/`Trans` can resolve message ids without
// having to load a real compiled catalog. Tests that wrap their tree in
// `<I18nProvider i18n={i18n}>` will see this active locale.
i18n.loadAndActivate({ locale: "en", messages: {} });

const noop = (): void => {
  return;
};

// Set up the Vitest jsdom environment with custom matchers and browser shims.
function _setupVitestDom(): void {
  expect.extend({
    toHaveSameMembers: expectToHaveSameMembers,
  });

  // Add a mocked implementation of `matchMedia` for all DOM tests.
  if (!window.matchMedia) {
    window.matchMedia = function (query): MediaQueryList {
      return {
        matches: false,
        media: query,
        onchange: null,
        addListener: noop,
        removeListener: noop,
        addEventListener: noop,
        removeEventListener: noop,
        dispatchEvent: () => {
          return false;
        },
      };
    };
  }

  // Add a mocked implementation of `ResizeObserver` for all DOM tests.
  if (!window.ResizeObserver) {
    window.ResizeObserver = class ResizeObserver {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
  }

  // jsdom implements no layout, so it ships no `scrollIntoView`. Mantine's
  // Combobox calls it when the highlighted option changes, which any test that
  // opens a `Select` and picks an option will do. The resulting TypeError is
  // thrown from a listener rather than from the test body, so it surfaces as a
  // vitest "unhandled error" that fails the RUN while every test still passes,
  // which is a confusing way to break CI.
  if (!window.HTMLElement.prototype.scrollIntoView) {
    window.HTMLElement.prototype.scrollIntoView = noop;
  }
}

_setupVitestDom();
afterEach(() => {
  cleanup();
});
