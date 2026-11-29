/** Specimen Aliquot Balance checked SVG paint parity across transfer frames. */

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getSpecimenTimelineFromTheme } from "../presets/SpecimenAliquotBalance/SpecimenAliquotBalanceTextGeometry";
import { SpecimenCheckedLabel } from "../presets/SpecimenAliquotBalance/SpecimenCheckedLabel";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SpecimenAliquotBalance/SpecimenAliquotBalance.schema";

const preset = "specimen-aliquot-balance";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getLiveSlotText(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slot: Readonly<TextSlot>,
  frame: number,
): string {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getSpecimenTimelineFromTheme(input, theme)[frame];
  const liveVolumes = input.aliquots.map((aliquot, index) => {
    const progress = motion.ramp(
      frame,
      36 + index * motion.scaleStagger(12),
      motion.scale(24),
      motion.entrance.easing,
    );
    return aliquot.volume * progress;
  });
  const liveTransferred = liveVolumes.reduce((sum, value) => {
    return sum + value;
  }, 0);
  const liveParent = input.parent.volume - liveTransferred;
  assert.ok(Math.abs(liveTransferred - pose.transferred) < 1e-5);
  assert.ok(Math.abs(liveParent - pose.parentVolume) < 1e-5);
  if (slot.slotId === "parent.volume" || slot.slotId === "ledger.remainder") {
    return liveParent.toFixed(1);
  }
  if (slot.slotId === "ledger.transferred") {
    return liveTransferred.toFixed(1);
  }
  const match = slot.slotId.match(/^aliquots\.(\d+)\.volume$/);
  if (match) {
    const index = Number(match[1]);
    assert.ok(Math.abs(liveVolumes[index] - pose.aliquotVolumes[index]) < 1e-5);
    return liveVolumes[index].toFixed(1);
  }
  return slot.text;
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    if (slot.slotId === "equation" && frame < 108) {
      assert.doesNotMatch(markup, /data-text-slot="equation"/);
      return;
    }
    const activeText = _getLiveSlotText(input, source, slot, frame);
    const measured = getStockTextLayoutFromSlot({ ...slot, text: activeText });
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("specimen aliquot balance painted SVG spans match preflight across pre-transfer, mid-transfer, and settled frames", () => {
  const source = fixtures.theme("figtreeStudio");
  const defaultInput = stockContracts[preset].defaultInput;
  assert.equal(fixtures.report(preset, defaultInput, source).ok, true);
  [24, 48, 72, 108, 150].forEach((frame) => {
    _assertPaintedFrame(defaultInput, source, frame);
  });

  const hiddenMarkup = fixtures.render(
    preset,
    stockContracts[preset].fixtures[4].input,
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="parent\.id"/);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="equation"/);
});

test("specimen aliquot balance admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 48);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("specimen aliquot balance admits Classic, throws on isolated direct paint, and rejects live-text drift", () => {
  const base = stockContracts[preset].defaultInput;
  const isolatedUnsupported: Input = {
    ...base,
    copy: { ...base.copy, remainder: "Remainder 界" },
  };
  assert.equal(
    fixtures.report(preset, isolatedUnsupported, fixtures.classic()).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(
      preset,
      isolatedUnsupported,
      fixtures.classic(),
      150,
    );
  });
  const source = fixtures.theme("figtreeStudio");
  assert.throws(() => {
    return fixtures.renderDirect(preset, isolatedUnsupported, source, 150);
  }, /copy\.remainder/);
  const declared = fixtures.slots(preset, base, source);
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: createElement(
          StockTextSlotsContext.Provider,
          { value: declared },
          createElement(
            "svg",
            null,
            createElement(SpecimenCheckedLabel, {
              slotId: "parent.volume",
              text: "99.9",
            }),
          ),
        ),
      }),
    );
  }, /invalid-input slotContext/);
});
