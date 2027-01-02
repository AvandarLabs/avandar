import { afterEach, expect, it, vi } from "vitest";
import { isPhone } from "./isPhone";

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([
  [390, 844, true, true],
  [844, 390, true, true],
  [768, 1024, true, false],
  [1280, 590, false, false],
])(
  "recognizes a phone from its screen and pointer",
  (width, height, coarse, expected) => {
    vi.stubGlobal("window", {
      screen: { width, height },
      matchMedia: () => {
        return { matches: coarse };
      },
    });
    expect(isPhone()).toBe(expected);
  },
);
