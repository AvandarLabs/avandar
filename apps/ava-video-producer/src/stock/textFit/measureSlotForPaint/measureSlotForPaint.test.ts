import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getChartSource } from "../../__tests__/chartSlots.fixtures";
import { getStockLabelSlot } from "../../primitives/stockTextSlots";
import { createTextFitCollector } from "../createTextFitCollector/createTextFitCollector";
import { measureSlotForPaint } from "./measureSlotForPaint";
import type { WrappedTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

const theme = makeResolvedVideoThemeFromSource(getChartSource());
const classicTheme = makeResolvedVideoThemeFromSource(
  DEFAULT_VIDEO_THEME_SOURCE,
);
const LONG_WITNESS = {
  text: "Hello world and everyone in it",
  slotId: "later",
  fieldPath: ["later"],
};

function _wrappedSlot({
  maxLines,
  slotTheme = theme,
}: Readonly<{ maxLines: number; slotTheme?: typeof theme }>): WrappedTextSlot {
  return getStockLabelSlot(
    slotTheme,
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
    slot: _wrappedSlot({ maxLines: 2 }),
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
    measureSlotForPaint({ collector, slot: _wrappedSlot({ maxLines: 1 }) }),
    undefined,
  );
  const report = collector.toReport();
  assert.equal(report.ok, false);
  assert.equal(report.issues[0]?.slotId, "label");
  assert.equal(report.issues[0]?.reason, "line-overflow");
});

test("wrapped overflow throws when there is no collector", () => {
  assert.throws(() => {
    measureSlotForPaint({
      collector: undefined,
      slot: _wrappedSlot({ maxLines: 1 }),
    });
  }, /demo\/label: line-overflow/u);
});

test("a witness that does not fit is reported under its own slot id", () => {
  const collector = createTextFitCollector("demo");
  const fitted = measureSlotForPaint({
    collector,
    slot: _wrappedSlot({ maxLines: 2 }),
    witnesses: [LONG_WITNESS],
  });
  assert.equal(fitted?.slot.slotId, "label");
  const { issues } = collector.toReport();
  assert.deepEqual(issues.map(prop("slotId")), ["later"]);
  assert.deepEqual(issues[0]?.fieldPath, ["later"]);
});

test("witnesses are still checked when the slot itself does not fit", () => {
  const collector = createTextFitCollector("demo");
  measureSlotForPaint({
    collector,
    slot: _wrappedSlot({ maxLines: 1 }),
    witnesses: [LONG_WITNESS],
  });
  assert.deepEqual(collector.toReport().issues.map(prop("slotId")), [
    "label",
    "later",
  ]);
});

test("a witness that shares the slot's id is not measured again", () => {
  const collector = createTextFitCollector("demo");
  measureSlotForPaint({
    collector,
    slot: _wrappedSlot({ maxLines: 2 }),
    witnesses: [{ ...LONG_WITNESS, slotId: "label" }],
  });
  assert.deepEqual(collector.toReport().issues, []);
});

test("Classic measures no witness", () => {
  const collector = createTextFitCollector("demo");
  const fitted = measureSlotForPaint({
    collector,
    slot: _wrappedSlot({ maxLines: 2, slotTheme: classicTheme }),
    witnesses: [LONG_WITNESS],
  });
  assert.equal(fitted?.profile, "classic");
  const report = collector.toReport();
  assert.deepEqual(report.issues, []);
  assert.deepEqual(Object.keys(report.layouts), ["label"]);
});

test("a Classic slot that fails preflight still has its witnesses checked", () => {
  const collector = createTextFitCollector("demo");
  const fitted = measureSlotForPaint({
    collector,
    slot: _wrappedSlot({ maxLines: 1, slotTheme: classicTheme }),
    witnesses: [LONG_WITNESS],
  });
  assert.equal(fitted, undefined);
  assert.deepEqual(collector.toReport().issues.map(prop("slotId")), [
    "label",
    "later",
  ]);
});

test("a witness that does not fit throws when there is no collector", () => {
  assert.throws(() => {
    measureSlotForPaint({
      collector: undefined,
      slot: _wrappedSlot({ maxLines: 2 }),
      witnesses: [LONG_WITNESS],
    });
  }, /demo\/later: line-overflow/u);
});
