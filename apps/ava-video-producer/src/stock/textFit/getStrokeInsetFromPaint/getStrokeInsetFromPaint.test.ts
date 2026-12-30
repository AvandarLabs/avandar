import assert from "node:assert/strict";
import test from "node:test";
import { getStrokeInsetFromPaint } from "./getStrokeInsetFromPaint";

const INSET = 8;

(
  [
    [
      "an opaque colour at full opacity insets by the full stroke",
      1,
      "#ff5500",
      INSET,
    ],
    ["a colour with alpha 0 insets nothing", 1, "#ff550000", 0],
    ["an rgba() colour with alpha 0 insets nothing", 1, "rgba(1, 2, 3, 0)", 0],
    [
      "a half-transparent colour still insets by the full stroke",
      1,
      "#ff550080",
      INSET,
    ],
    ["a stroke opacity of 0 insets nothing", 0, "#ff5500", 0],
    [
      "a colour with alpha 0 insets nothing at partial opacity",
      0.5,
      "#ff550000",
      0,
    ],
    [
      "a colour whose alpha cannot be read counts as opaque",
      1,
      "currentColor",
      INSET,
    ],
  ] as const
).forEach(([name, opacity, color, expected]) => {
  test(name, () => {
    assert.equal(
      getStrokeInsetFromPaint({ inset: INSET, opacity, color }),
      expected,
    );
  });
});
