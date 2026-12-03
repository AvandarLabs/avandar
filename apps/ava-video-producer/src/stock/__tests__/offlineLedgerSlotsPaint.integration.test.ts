/** Offline Ledger checked SVG paint parity across phases and faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { JournalParameterOfflinePocketFixtures as fixtures } from "./JournalParameterOfflinePocketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/OfflineLedger/OfflineLedger.schema";

const preset = "offline-ledger";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _isSlotPaintedAtFrame(slotId: string, frame: number): boolean {
  if (slotId === "copy.connected") {
    return frame < 36;
  }
  if (slotId === "copy.offline") {
    return frame >= 36;
  }
  if (slotId === "copy.storage") {
    return frame >= 44;
  }
  if (slotId === "copy.retained") {
    return frame >= 108;
  }
  return true;
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures
    .slots(preset, input, source)
    .filter((slot) => {
      return _isSlotPaintedAtFrame(slot.slotId, frame);
    })
    .forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
}

test("offline ledger painted SVG spans match preflight across connected, storage, and retained frames", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [18, 50, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });

  const hiddenMarkup = fixtures.render(
    preset,
    { ...stockContracts[preset].defaultInput, showLabels: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot=/);
});

test("offline ledger admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 18);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("offline ledger rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    surfaceLabel: "Field notebook 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "surfaceLabel" &&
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
