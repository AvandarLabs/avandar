import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getChartSource } from "../__tests__/chartSlots.fixtures";
import { getStockLabelSlot } from "../primitives/stockTextSlots";
import { createTextFitCollector } from "./createTextFitCollector/createTextFitCollector";
import { measureSlotForPaint } from "./measureSlotForPaint";
import type { WrappedTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";

const theme = makeResolvedVideoThemeFromSource(getChartSource());

function _wrappedSlot(maxLines: number): WrappedTextSlot {
  return getStockLabelSlot(
    theme,
    "demo",
    ["label"],
    "Hello world",
    10,
    20,
    50,
    14,
    maxLines,
  );
}

test("wrapped text that fits returns its measured lines", () => {
  const fitted = measureSlotForPaint({
    collector: undefined,
    slot: _wrappedSlot(2),
  });
  assert.equal(fitted?.profile, "generic");
  if (fitted?.profile === "generic") {
    assert.deepEqual(
      fitted.layout.lines.map(({ text }) => {
        return text;
      }),
      ["Hello", "world"],
    );
  }
});

test("wrapped overflow is recorded and leaves nothing to paint", () => {
  const collector = createTextFitCollector("demo");
  assert.equal(
    measureSlotForPaint({ collector, slot: _wrappedSlot(1) }),
    undefined,
  );
  const report = collector.toReport("wrapped");
  assert.equal(report.ok, false);
  assert.equal(report.issues[0]?.slotId, "label");
  assert.equal(report.issues[0]?.reason, "line-overflow");
});

test("wrapped overflow throws when there is no collector", () => {
  assert.throws(() => {
    measureSlotForPaint({ collector: undefined, slot: _wrappedSlot(1) });
  }, /demo\/label: line-overflow/u);
});
