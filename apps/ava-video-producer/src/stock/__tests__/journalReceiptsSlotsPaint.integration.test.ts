/** Journal Receipts checked SVG paint parity across phases and faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { JournalParameterOfflinePocketFixtures as fixtures } from "./JournalParameterOfflinePocketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/JournalReceipts/JournalReceipts.schema";

const preset = "journal-receipts";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _isSlotPaintedAtFrame(slotId: string, frame: number): boolean {
  if (slotId === "copy.disconnected") {
    return frame < 36;
  }
  if (slotId === "copy.reconnected") {
    return frame >= 36;
  }
  if (slotId.startsWith("entries.")) {
    return frame >= 56;
  }
  if (slotId.startsWith("receipts.0.")) {
    return frame >= 60;
  }
  if (slotId.startsWith("receipts.1.")) {
    return frame >= 72;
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

test("journal receipts painted SVG spans match preflight across disconnected, open, and settled frames", () => {
  const source = fixtures.theme("figtreeStudio");
  const verticalInput: Input = {
    ...stockContracts[preset].defaultInput,
    foldDirection: "vertical",
  };
  const noIdInput: Input = {
    ...stockContracts[preset].defaultInput,
    showIdentifiers: false,
  };
  [verticalInput, noIdInput].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [18, 56, 65, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });

  const hiddenMarkup = fixtures.render(
    preset,
    { ...verticalInput, showLabels: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot=/);
});

test("journal receipts admits and paints all twelve primary face and weight instances", () => {
  const input: Input = {
    ...stockContracts[preset].defaultInput,
    foldDirection: "vertical",
  };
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

test("journal receipts rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    foldDirection: "vertical",
    copy: {
      ...stockContracts[preset].defaultInput.copy,
      journal: "Local journal 界",
    },
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "copy.journal" &&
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
