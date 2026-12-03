/** Wide Table To Observations checked SVG paint parity across phases. */
import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getMeasurementStripFromFrame } from "../presets/WideTableToObservations/getMeasurementStripFromFrame";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/WideTableToObservations/WideTableToObservations.schema";

const preset = "wide-table-to-observations";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _createClearedInput(): Input {
  return {
    ...stockContracts[preset].fixtures[3].input,
    measures: [
      { id: "received", label: "Received", unit: " " },
      { id: "used", label: "Used", unit: " " },
    ],
    subjects: [
      {
        id: "a",
        label: " ",
        values: [
          { measureId: "received", value: 12 },
          { measureId: "used", value: 8 },
        ],
      },
      {
        id: "b",
        label: " ",
        values: [
          { measureId: "received", value: 5 },
          { measureId: "used", value: null },
        ],
      },
    ],
  };
}

function _getStripSlotPose(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
  slotId: string,
): Readonly<{ x: number; y: number }> | undefined {
  const match = slotId.match(/^strips\.(\d)\.(\d)\.(value|measure)$/);
  if (!match) {
    return undefined;
  }
  const resolved = makeResolvedVideoThemeFromSource(source);
  const scene = getMeasurementStripFromFrame({
    input,
    frame,
    subjectIndex: Number(match[1]),
    measureIndex: Number(match[2]),
    motion: makeVideoMotionFromTokens(resolved.semantic.motion),
  });
  const offsetX =
    match[3] === "value"
      ? Motion.mix({ t: scene.progress, from: 174, to: 440 })
      : Motion.mix({ t: scene.progress, from: 10, to: 218 });
  return { x: scene.x + offsetX, y: scene.y };
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const slotMap = new Map(
    fixtures.slots(preset, input, source).map((slot) => {
      return [slot.slotId, slot];
    }),
  );
  const paintedIds = [
    "copy.context",
    frame < 111 ? "copy.source" : "copy.result",
    "headings.subject",
    "headings.measure",
    "headings.value",
    "headings.unit",
    "ledger.omitted",
    "source.measures.0.label",
    "source.measures.1.label",
    "strips.0.0.value",
    "strips.0.0.measure",
    "strips.1.0.value",
    "strips.1.0.measure",
    "strips.0.1.value",
    "strips.0.1.measure",
    "strips.1.1.value",
  ];
  paintedIds.forEach((slotId) => {
    const slot = slotMap.get(slotId);
    assert.ok(slot, `missing slot ${slotId}`);
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slotId);
    assertGeospatialSlotPaint(
      measured.value,
      markup,
      _getStripSlotPose(input, source, frame, slotId),
    );
  });
}

test("wide table to observations painted SVG spans match preflight across setup, travel, and settled frames", () => {
  const input = _createClearedInput();
  const source = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  [36, 70, 95, 111, 150].forEach((frame) => {
    _assertPaintedFrame(input, source, frame);
  });
});

test("wide table to observations admits and paints all twelve primary face and weight instances", () => {
  const input = _createClearedInput();
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("wide table to observations rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ..._createClearedInput(),
    copy: {
      ..._createClearedInput().copy,
      context: "Document 界",
    },
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "copy.context" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 150);
    });
  });
  const classicTheme = fixtures.theme("arial");
  assert.equal(
    fixtures.report(preset, missingGlyphInput, classicTheme).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classicTheme, 150);
  });
});
