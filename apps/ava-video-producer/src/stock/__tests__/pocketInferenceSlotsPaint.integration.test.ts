/** Pocket Inference checked SVG paint parity across faces and motion frames. */

import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/PocketInference/PocketInference.fixtures";
import { getPocketTimelineFromTheme } from "../presets/PocketInference/PocketInferenceTextGeometry";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { JournalParameterOfflinePocketFixtures } from "./JournalParameterOfflinePocketFixtures";

const { patchDataText, render, report, slots } =
  JournalParameterOfflinePocketFixtures;

const PRIMARY_INSTANCES = ["figtreeStudio", "inter", "jetbrainsMono"].flatMap(
  (font) => {
    return [400, 500, 600, 700].map((weight) => {
      return { font, weight };
    });
  },
);

test("pocket-inference keeps painted text identical to preflight across primary faces", () => {
  PRIMARY_INSTANCES.forEach(({ font, weight }) => {
    const source = patchDataText({ font, weight });
    const checked = report("pocket-inference", fixtures[3].input, source);
    assert.equal(checked.ok, true, `${font}@${weight} must pass`);
    const markup = render("pocket-inference", fixtures[3].input, source, 150);
    slots("pocket-inference", fixtures[3].input, source).forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
  });
});

test("pocket-inference matches live moving coordinates for cartridge and input slots", () => {
  const source = patchDataText({ font: "figtreeStudio", weight: 400 });
  const resolved = makeResolvedVideoThemeFromSource(source);
  const timeline = getPocketTimelineFromTheme(resolved);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const checked = report("pocket-inference", DEFAULT_INPUT, source);
  assert.equal(checked.ok, true);
  [26, 44].forEach((frame) => {
    const pose = timeline[frame];
    const liveCartridgeY = Motion.mix({
      t: motion.ramp(frame, 20, motion.scale(16)),
      from: 106,
      to: 130,
    });
    const liveInputY = Motion.mix({
      t: motion.ramp(frame, 38, motion.scale(16)),
      from: 218,
      to: 228,
    });
    assert.ok(Math.abs(liveCartridgeY - pose.cartridgeY) < 1e-5);
    assert.ok(Math.abs(liveInputY - pose.inputY) < 1e-5);
    const markup = render("pocket-inference", DEFAULT_INPUT, source, frame);
    slots("pocket-inference", DEFAULT_INPUT, source).forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      const liveY =
        slot.slotId === "model.label" || slot.slotId === "model.detail"
          ? slot.y + (liveCartridgeY - 130)
          : slot.slotId === "input.label" || slot.slotId === "input.text"
            ? slot.y + (liveInputY - 228)
            : slot.y;
      assertGeospatialSlotPaint(measured.value, markup, {
        x: slot.x,
        y: liveY,
      });
    });
  });
  const hiddenMarkup = render(
    "pocket-inference",
    { ...DEFAULT_INPUT, showLabels: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot=/);
});

test("pocket-inference rejects unsupported glyphs on curated faces while Classic admits them", () => {
  const unsupported = {
    ...DEFAULT_INPUT,
    response: { label: "Unsupported 界", lines: ["Local only"] },
  };
  const curatedSource = patchDataText({ font: "figtreeStudio", weight: 400 });
  assert.equal(
    report("pocket-inference", unsupported, DEFAULT_VIDEO_THEME_SOURCE).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return render(
      "pocket-inference",
      unsupported,
      DEFAULT_VIDEO_THEME_SOURCE,
      150,
    );
  });
  const checked = report("pocket-inference", unsupported, curatedSource);
  assert.equal(checked.ok, false);
  assert.ok(
    checked.issues.some((issue) => {
      return (
        issue.slotId === "response.label" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return render("pocket-inference", unsupported, curatedSource, 150);
  }, /response\.label/);
});
