import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { buildMotionCurveMessageFromSlot } from "./buildMotionCurveMessageFromSlot";
import type { SingleLineTextSlot } from "../stockTextLayout.types";

const SLOT: SingleLineTextSlot = {
  item: "fixture",
  slotId: "rows.1.token",
  fieldPath: ["rows", 1, "id"],
  tokenPath: "text.graphic.data",
  text: "2",
  role: makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE).semantic
    .text.graphic.data,
  fontSize: 12,
  x: 0,
  y: 0,
  width: 18,
  policy: "single-line",
};

test("a scale-arrive slot names motion.travel.easing in its message", () => {
  assert.equal(
    buildMotionCurveMessageFromSlot({
      ...SLOT,
      unsupportedGeometry: "scale-arrive",
      unsupportedGeometryField: "motion.travel.easing",
    }),
    "Motion curve motion.travel.easing can leave the 0 to 1 range, so this moving text cannot be checked. Use a curve that stays between 0 and 1.",
  );
});

test("a scale-arrive slot on a named easing profile names that profile's path", () => {
  assert.equal(
    buildMotionCurveMessageFromSlot({
      ...SLOT,
      unsupportedGeometry: "scale-arrive",
      unsupportedGeometryField: "motion.easingProfiles.snappy",
    }),
    "Motion curve motion.easingProfiles.snappy can leave the 0 to 1 range, so this moving text cannot be checked. Use a curve that stays between 0 and 1.",
  );
});

test("a scale-arrive slot without an explicit field gets no message", () => {
  assert.equal(
    buildMotionCurveMessageFromSlot({
      ...SLOT,
      unsupportedGeometry: "scale-arrive",
    }),
    undefined,
  );
});

test("a rough-pill slot gets no motion-curve message even with a field", () => {
  assert.equal(
    buildMotionCurveMessageFromSlot({
      ...SLOT,
      unsupportedGeometry: "rough-pill",
      unsupportedGeometryField: "sketch.box",
    }),
    undefined,
  );
});
