import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  getGeospatialLabelSlot,
  withGeospatialTextClearance,
} from "../presets/geospatial/geospatialTextSlots";
import { getFittedStockTextLayout } from "../primitives/FitText/wrapTextToLines";
import { getChartSource } from "./chartSlots.fixtures";

function _slot() {
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  return getGeospatialLabelSlot(
    theme,
    "kernel-density-spread",
    ["radii"],
    "1",
    0,
    20,
    45,
    20,
    1,
  );
}
test("wrapped animation envelopes reject hidden states through canonical checked drawing", () => {
  const slot = { ..._slot(), envelopeTexts: ["888888"] };
  const measured = getStockTextLayoutFromSlot(slot);
  assert.equal(measured.ok, false);
  if (!measured.ok) {
    assert.equal(measured.issues[0].slotId, "radii");
  }
  assert.throws(() => {
    return getFittedStockTextLayout({
      ...slot,
      fontSize: 20,
      slotContext: { ...slot, checked: true },
    });
  }, /radii/);
});
test("wrapped envelopes retain exact primary run and reserve every multiline neighbor state", () => {
  const slot = { ..._slot(), width: 200, envelopeTexts: ["888888"] };
  const measured = getStockTextLayoutFromSlot(slot);
  assert.ok(measured.ok && measured.value.profile === "generic");
  assert.equal(measured.value.layout.lines[0].run.originalText, "1");
  assert.ok(
    measured.value.envelope &&
      measured.value.envelope.width > measured.value.width,
  );
  const neighbor = { ..._slot(), slotId: "neighbor", x: 30, width: 200 };
  const slots = withGeospatialTextClearance(
    [slot, neighbor],
    [{ slotId: "neighbor", left: ["radii"] }],
  );
  assert.equal(getStockTextLayoutFromSlot(slots[1]).ok, false);
});
test("numeric consumer certificate limits remain structured and classic wrapping remains unchanged", () => {
  const slot = {
    ..._slot(),
    unsupportedNumericDomain: { minimum: -1, maximum: 30 },
  };
  const measured = getStockTextLayoutFromSlot(slot);
  assert.equal(measured.ok, false);
  if (!measured.ok) {
    assert.equal(measured.issues[0].reason, "unsupported-numeric-domain");
  }
  const theme = makeResolvedVideoThemeFromSource(getChartSource("arial"));
  assert.equal(
    getStockTextLayoutFromSlot({
      ...slot,
      role: theme.semantic.text.graphic.data,
      envelopeTexts: ["8".repeat(200)],
    }).ok,
    true,
  );
});

test("wrapped witnesses keep every later line inside the authored rectangle and reject malformed envelopes", () => {
  const slot = {
    ..._slot(),
    fontSize: 12,
    width: 70,
    maxLines: 4,
    text: "one",
    availableBounds: { x: 0, y: 0, width: 200, height: 25 },
    envelopeTexts: ["one two three four five"],
  };
  const measured = getStockTextLayoutFromSlot(slot);
  assert.ok(!measured.ok);
  assert.equal(measured.issues[0].reason, "height-overflow");
  assert.equal(measured.issues[0].field, "availableBounds");
  const malformed = getStockTextLayoutFromSlot({
    ..._slot(),
    envelopeTexts: Array.from({ length: 65 }, () => {
      return "1";
    }),
  });
  assert.ok(!malformed.ok);
  assert.equal(malformed.issues[0].field, "envelopeTexts");
});
