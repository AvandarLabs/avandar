import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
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
  const checked = report("pocket-inference", DEFAULT_INPUT, source);
  assert.equal(checked.ok, true);
  [26, 44].forEach((frame) => {
    const pose = timeline[frame];
    const markup = render("pocket-inference", DEFAULT_INPUT, source, frame);
    slots("pocket-inference", DEFAULT_INPUT, source).forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      const liveY =
        slot.slotId === "model.label" || slot.slotId === "model.detail"
          ? slot.y + (pose.cartridgeY - 130)
          : slot.slotId === "input.label" || slot.slotId === "input.text"
            ? slot.y + (pose.inputY - 228)
            : slot.y;
      assertGeospatialSlotPaint(measured.value, markup, {
        x: slot.x,
        y: liveY,
      });
    });
  });
});

test("pocket-inference rejects unsupported glyphs on curated faces while Classic admits them", () => {
  const unsupported = {
    ...DEFAULT_INPUT,
    response: { label: "Unsupported 界", lines: ["Local only"] },
  };
  assert.equal(
    report("pocket-inference", unsupported, DEFAULT_VIDEO_THEME_SOURCE).ok,
    true,
  );
  const checked = report(
    "pocket-inference",
    unsupported,
    patchDataText({ font: "figtreeStudio", weight: 400 }),
  );
  assert.equal(checked.ok, false);
  assert.ok(
    checked.issues.some((issue) => {
      return (
        issue.slotId === "response.label" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
});
