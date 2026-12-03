/** Disclosure Aperture checked SVG paint parity across fields and copies. */
import assert from "node:assert/strict";
import test from "node:test";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { stockContracts } from "../registry/stockContracts";
import { CustodyDashboardApertureDetourFixtures as fixtures } from "./CustodyDashboardApertureDetourFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/DisclosureAperture/DisclosureAperture.schema";

const preset = "disclosure-aperture";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _createAllRetainInput(
  direction: Input["direction"] = "left-to-right",
): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    direction,
    fields: base.fields.map((field) => {
      return { ...field, disclosure: "retain" as const };
    }),
  };
}

function _getLocalPose(slotId: string): { x: number; y: number } | undefined {
  if (/^(?:fields|copies)\.\d+\.label$/.test(slotId)) {
    return { x: 34, y: 16 };
  }
  if (/^(?:fields|copies)\.\d+\.value$/.test(slotId)) {
    return { x: 34, y: 46 };
  }
  return undefined;
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(
      measured.value,
      markup,
      _getLocalPose(slot.slotId),
    );
  });
}

test("disclosure aperture painted SVG spans match preflight across captions, originals, and mounted copies", () => {
  const source = fixtures.theme("figtreeStudio");
  (["left-to-right", "right-to-left"] as const).forEach((direction) => {
    const retainInput = _createAllRetainInput(direction);
    const report = fixtures.report(preset, retainInput, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [18, 48, 150].forEach((frame) => {
      _assertPaintedFrame(retainInput, source, frame);
    });
  });

  const emptyShareInput: Input = {
    ..._createAllRetainInput("left-to-right"),
    fields: [
      { id: "empty-share", label: "", value: "", disclosure: "share" },
      {
        id: "kept",
        label: "Example note",
        value: "Blue crate",
        disclosure: "retain",
      },
    ],
  };
  assert.equal(fixtures.report(preset, emptyShareInput, source).ok, true);
  _assertPaintedFrame(emptyShareInput, source, 48);
  _assertPaintedFrame(emptyShareInput, source, 150);

  const hiddenMarkup = fixtures.render(
    preset,
    { ...stockContracts[preset].defaultInput, showLabels: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot=/);
});

test("disclosure aperture admits and paints all twelve primary face and weight instances", () => {
  const input = _createAllRetainInput("left-to-right");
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

test("disclosure aperture rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ..._createAllRetainInput("left-to-right"),
    copy: {
      ...stockContracts[preset].defaultInput.copy,
      boundary: "Sharing boundary 界",
    },
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "copy.boundary" &&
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
