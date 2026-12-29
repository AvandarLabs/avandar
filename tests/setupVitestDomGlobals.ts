import { i18n } from "@lingui/core";
import "@testing-library/jest-dom/vitest";
import { expect } from "vitest";
import { expectToHaveSameMembers } from "./expectToHaveSameMembers";

const noop = (): void => {
  return;
};

function _MockResizeObserver(): ResizeObserver {
  return {
    observe: noop,
    unobserve: noop,
    disconnect: noop,
  };
}

/**
 * Initializes Lingui, custom Vitest matchers, and browser API shims expected
 * by DOM component tests (`matchMedia`, `ResizeObserver`, `scrollIntoView`).
 */
export function setupVitestDomGlobals(): void {
  // Activate the Lingui singleton with an empty English catalog so any test
  // that mounts a component using `t`/`Trans` can resolve message ids without
  // loading a real compiled catalog.
  i18n.loadAndActivate({ locale: "en", messages: {} });

  expect.extend({
    toHaveSameMembers: expectToHaveSameMembers,
  });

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

  if (!window.ResizeObserver) {
    window.ResizeObserver =
      /* oxlint-disable-next-line avandar/no-double-assertion --
         The mock is a factory function, so TypeScript cannot relate it to the
         ResizeObserver constructor type */
      _MockResizeObserver as unknown as typeof ResizeObserver;
  }

  // Simulated DOM environments do not implement layout and may omit
  // `scrollIntoView`. Mantine's Combobox calls it when the highlighted option
  // changes; without a stub, the TypeError fires inside an event listener and
  // surfaces as an unhandled Vitest error even when every test passes.
  if (!window.HTMLElement.prototype.scrollIntoView) {
    window.HTMLElement.prototype.scrollIntoView = noop;
  }
}
