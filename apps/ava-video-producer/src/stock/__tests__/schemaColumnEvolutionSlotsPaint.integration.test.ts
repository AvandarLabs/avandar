/** Schema Column Evolution painted spans, 12 faces, and missing glyphs. */
import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { EvolutionReleaseFixtures as fixtures } from "./EvolutionReleaseFixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "schema-column-evolution";

type EvolutionInput = (typeof stockContracts)[typeof preset]["defaultInput"];
type EvolutionSource = ReturnType<typeof getChartSource>;
type EvolutionReport = ReturnType<typeof fixtures.report>;
type EvolutionMotion = ReturnType<typeof makeVideoMotionFromTokens>;

/**
 * Asserts the earlier-record rows, which stay on the table at every frame of
 * the expansion.
 */
function _assertEarlierRecordSlots(
  options: Readonly<{
    input: EvolutionInput;
    report: EvolutionReport;
    markup: string;
    tableX: number;
  }>,
): void {
  const { input, report, markup, tableX } = options;
  input.earlierRecords.forEach((_, index) => {
    const rowY = 220 + index * 65;
    assertGeospatialSlotPaint(
      report.layouts[`earlierRecords.${index}.label`],
      markup,
      { x: tableX + 14, y: rowY + 16 },
    );
    assertGeospatialSlotPaint(
      report.layouts[`earlierRecords.${index}.id`],
      markup,
      { x: tableX + 14, y: rowY + 52 },
    );
    assertGeospatialSlotPaint(
      report.layouts[`earlierRecords.${index}.recordedValue`],
      markup,
      { x: tableX + 310, y: rowY + 15 },
    );
    assertGeospatialSlotPaint(
      report.layouts[`earlierRecords.${index}.addedValue`],
      markup,
      { x: tableX + 535, y: rowY + 15 },
    );
  });
}

/**
 * Asserts the later-record row, which appears once the expansion is under way.
 */
function _assertLaterRecordSlots(
  options: Readonly<{
    input: EvolutionInput;
    report: EvolutionReport;
    markup: string;
    tableX: number;
  }>,
): void {
  const { input, report, markup, tableX } = options;
  const laterY = 220 + input.earlierRecords.length * 65;
  assertGeospatialSlotPaint(report.layouts["laterRecord.label"], markup, {
    x: tableX + 14,
    y: laterY + 16,
  });
  assertGeospatialSlotPaint(report.layouts["laterRecord.id"], markup, {
    x: tableX + 14,
    y: laterY + 52,
  });
  assertGeospatialSlotPaint(
    report.layouts["laterRecord.recordedValue"],
    markup,
    {
      x: tableX + 310,
      y: laterY + 15,
    },
  );
  assertGeospatialSlotPaint(report.layouts["laterRecord.addedValue"], markup, {
    x: tableX + 535,
    y: laterY + 15,
  });
}

/** Asserts every slot painted at one frame of the column expansion. */
function _assertExpansionFrame(
  options: Readonly<{
    input: EvolutionInput;
    source: EvolutionSource;
    report: EvolutionReport;
    motion: EvolutionMotion;
    frame: number;
  }>,
): void {
  const { input, source, report, motion, frame } = options;
  const expansion = motion.ramp(
    frame,
    12,
    motion.scale(36),
    motion.travel.easing,
  );
  const tableX = Motion.mix({ t: expansion, from: 190, to: 80 });
  const markup = fixtures.render(preset, input, source, frame);
  assertGeospatialSlotPaint(report.layouts["phaseLabels.before"], markup);
  assertGeospatialSlotPaint(report.layouts["phaseLabels.expanded"], markup);
  assertGeospatialSlotPaint(report.layouts.evidenceLabel, markup);
  if (frame >= 132) {
    assertGeospatialSlotPaint(report.layouts["phaseLabels.later"], markup);
  }
  assertGeospatialSlotPaint(report.layouts["fields.existingLabel"], markup, {
    x: tableX + 310,
    y: 162,
  });
  assertGeospatialSlotPaint(report.layouts["fields.addedLabel"], markup, {
    x: tableX + 535,
    y: 162,
  });
  _assertEarlierRecordSlots({ input, report, markup, tableX });
  if (frame >= 93) {
    _assertLaterRecordSlots({ input, report, markup, tableX });
  }
}

test("schema column evolution checked paint matches Node preflight across setup, expansion, and settled frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = getChartSource(font);
    const theme = makeResolvedVideoThemeFromSource(source);
    const motion = makeVideoMotionFromTokens(theme.semantic.motion);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
    [0, 24, 72, 110, 150].forEach((frame) => {
      _assertExpansionFrame({ input, source, report, motion, frame });
    });
  });
});

test("schema column evolution preserves measured spans across all twelve primary face instances", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    (["400", "500", "600", "700"] as const).forEach((weight) => {
      const source = GeneralFitTextFixtures.source(font, weight, 0.04);
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const header = report.layouts["fields.existingLabel"];
      assert.ok(header.profile === "generic");
      assert.equal(header.style.font.fontId, font);
      assert.equal(header.style.font.weight, Number(weight));
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(header, markup);
      assertGeospatialSlotPaint(report.layouts["phaseLabels.before"], markup);
      assertGeospatialSlotPaint(
        report.layouts["laterRecord.addedValue"],
        markup,
      );
      assertGeospatialSlotPaint(report.layouts.evidenceLabel, markup);
    });
  });
});

test("schema column evolution rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    fields: {
      ...base.fields,
      addedLabel: "界 mode",
    },
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "fields.addedLabel" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /fields\.addedLabel/);
});
