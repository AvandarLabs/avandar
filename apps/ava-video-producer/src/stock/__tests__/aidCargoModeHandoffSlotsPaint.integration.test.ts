/** Aid Cargo Mode Handoff checked SVG paint parity across moving poses. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getAidCargoTimelineFromTheme } from "../presets/AidCargoModeHandoff/AidCargoModeHandoffTextGeometry";
import { getCargoPositionFromInputAndFrame } from "../presets/AidCargoModeHandoff/getCargoPositionFromInputAndFrame";
import { getCarrierPositionFromInputAndFrame } from "../presets/AidCargoModeHandoff/getCarrierPositionFromInputAndFrame";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/AidCargoModeHandoff/AidCargoModeHandoff.schema";

const preset = "aid-cargo-mode-handoff";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _createSingleParcelInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return { ...base, parcels: [base.parcels[0]] };
}

function _assertMotionAgreement(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getAidCargoTimelineFromTheme(input, theme)[frame];
  input.carriers.forEach((_carrier, index) => {
    const live = getCarrierPositionFromInputAndFrame({
      input,
      frame,
      index,
      motion,
    });
    assert.ok(
      Math.abs(live.x - pose.carrierXs[index]) < 1e-5,
      `carrier ${index} frame ${frame}: ${live.x} vs ${pose.carrierXs[index]}`,
    );
  });
  input.parcels.forEach((_parcel, parcelIndex) => {
    const live = getCargoPositionFromInputAndFrame({
      input,
      frame,
      parcelIndex,
      motion,
    });
    assert.ok(
      Math.abs(live.x - pose.parcels[parcelIndex].x) < 1e-5 &&
        Math.abs(live.y - pose.parcels[parcelIndex].y) < 1e-5,
      `parcel ${parcelIndex} frame ${frame}: (${live.x},${live.y}) vs (${pose.parcels[parcelIndex].x},${pose.parcels[parcelIndex].y})`,
    );
  });
}

function _extractSlotIds(markup: string): string[] {
  return [...markup.matchAll(/data-text-slot="([^"]+)"/g)].map((match) => {
    return match[1];
  });
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  _assertMotionAgreement(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  const slots = fixtures.slots(preset, input, source);
  assert.equal(new Set(_extractSlotIds(markup)).size, slots.length);
  slots.forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("aid cargo mode handoff painted SVG spans match preflight and pure timeline across travel frames", () => {
  const source = fixtures.theme("figtreeStudio");
  const singleParcel = _createSingleParcelInput();
  const slowSource = fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { tempo: { slow: 0.8 } },
          semantic: { motion: { tempo: "$atomic.tempo.slow" } },
        },
      },
    },
  });
  [source, slowSource].forEach((themeSource) => {
    assert.equal(fixtures.report(preset, singleParcel, themeSource).ok, true);
    [24, 46, 72, 94, 122, 150].forEach((frame) => {
      _assertPaintedFrame(singleParcel, themeSource, frame);
    });
  });

  const hiddenMarkup = fixtures.render(
    preset,
    { ...singleParcel, showParcelLabels: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="parcels\.0\.label"/);
  assert.doesNotMatch(
    hiddenMarkup,
    /data-text-slot="parcels\.0\.legendOrdinal"/,
  );
});

test("aid cargo mode handoff admits and paints all twelve primary face and weight instances", () => {
  const singleParcel = _createSingleParcelInput();
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, singleParcel, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(singleParcel, source, 150);
    });
  });
});

test("aid cargo mode handoff rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const singleParcel = _createSingleParcelInput();
  const missingGlyphInput: Input = {
    ...singleParcel,
    receivingLabel: "Team 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "receivingLabel" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 150);
    });
  });

  const classic = fixtures.classic();
  assert.equal(fixtures.report(preset, missingGlyphInput, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classic, 150);
  });
});
