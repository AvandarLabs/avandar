/** Recurring Leak Prevention checked SVG paint parity across phases. */
import assert from "node:assert/strict";
import test from "node:test";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/RecurringLeakPrevention/RecurringLeakPrevention.schema";

const preset = "recurring-leak-prevention";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getPaintedSlotIds(input: Readonly<Input>, frame: number): string[] {
  const observationSlotId =
    input.retest === "stopped"
      ? "labels.stopped"
      : input.retest === "still-leaking"
        ? "labels.continued"
        : "labels.untested";
  const phaseSlotId =
    frame < 63
      ? "labels.containment"
      : frame < 107 || input.retest === "not-tested"
        ? "labels.repair"
        : "labels.test";
  return [
    "labels.example",
    "fixtureLabel",
    "workerLabel",
    ...(input.showPhaseCaptions ? [phaseSlotId] : []),
    "repair.label",
    observationSlotId,
  ];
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
  _getPaintedSlotIds(input, frame).forEach((slotId) => {
    const slot = slotMap.get(slotId);
    assert.ok(slot, `missing slot ${slotId}`);
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("recurring leak prevention painted SVG spans match preflight across all phases and gestures", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const scenarios: ReadonlyArray<{
    input: Input;
    frames: readonly number[];
  }> = [
    { input: defaultInput, frames: [20, 50, 75, 130] },
    {
      input: {
        ...defaultInput,
        repair: { label: "Tighten the joint", gesture: "tighten" },
        retest: "still-leaking",
        showPhaseCaptions: false,
      },
      frames: [50, 90, 150],
    },
    {
      input: {
        ...defaultInput,
        retest: "not-tested",
        showPhaseCaptions: true,
      },
      frames: [50, 130],
    },
  ];
  const source = fixtures.theme("figtreeStudio");
  scenarios.forEach(({ input, frames }) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    frames.forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("recurring leak prevention admits and paints all twelve primary face and weight instances", () => {
  const input = stockContracts[preset].defaultInput;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(input, source, 130);
    });
  });
});

test("recurring leak prevention rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    fixtureLabel: "Joint 界",
  };
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "fixtureLabel" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 50);
    });
  });
  const classicTheme = fixtures.theme("arial");
  assert.equal(
    fixtures.report(preset, missingGlyphInput, classicTheme).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classicTheme, 50);
  });
});
