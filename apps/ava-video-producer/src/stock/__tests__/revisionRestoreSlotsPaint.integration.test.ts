/** Revision Restore checked SVG paint parity across status and line swaps. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { PriorityRejectRevisionScheduleFixtures as fixtures } from "./PriorityRejectRevisionScheduleFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/RevisionRestore/RevisionRestore.schema";

const preset = "revision-restore";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getActiveTextForSlot(
  input: Readonly<Input>,
  slot: Readonly<TextSlot>,
  frame: number,
): string | undefined {
  if (slot.slotId === "statusLabels.current") {
    return frame < 126
      ? input.statusLabels.current
      : input.statusLabels.restored;
  }
  const match = slot.slotId.match(/^current\.content\.(\d+)$/);
  if (!match) {
    return slot.text;
  }
  const index = Number(match[1]);
  const selected = input.revisions.find(propEq("id", input.restoreRevisionId));
  const previous = input.revisions[input.revisions.length - 1].content;
  const selectedContent = selected ? selected.content : [];
  const numLines = Math.max(previous.length, selectedContent.length);
  return frame >= 78 + ((index + 1) * 48) / numLines
    ? selectedContent[index]
    : previous[index];
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const activeText = _getActiveTextForSlot(input, slot, frame);
    if (activeText === undefined) {
      return;
    }
    const measured = getStockTextLayoutFromSlot({ ...slot, text: activeText });
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("revision restore painted SVG spans match preflight before and after line and status swaps", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[2].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [36, 108, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("revision restore admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("revision restore rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    statusLabels: {
      ...stockContracts[preset].defaultInput.statusLabels,
      restored: "Restored 界",
    },
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "statusLabels.current" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 36);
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
