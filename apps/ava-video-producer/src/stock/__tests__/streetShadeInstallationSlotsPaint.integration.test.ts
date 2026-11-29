/** Street Shade Installation checked SVG paint parity across shade stages. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { SceneLabel } from "../presets/StreetShadeInstallation/SceneLabel";
import { getShadeTimelineFromTheme } from "../presets/StreetShadeInstallation/StreetShadeInstallationTextGeometry";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/StreetShadeInstallation/StreetShadeInstallation.schema";

const preset = "street-shade-installation";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertTimelineParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getShadeTimelineFromTheme(input, theme)[frame];
  input.installations.forEach((item, index) => {
    const zone = input.zones.find(propEq("id", item.zoneId));
    assert.ok(zone);
    const liveWidth =
      (item.addedShadeM2 / zone.areaM2) *
      600 *
      motion.ramp(
        frame,
        36 + index * motion.scaleStagger(4),
        motion.scale(60),
        motion.travel.easing,
      );
    assert.ok(Math.abs(liveWidth - pose.installationWidths[index]) < 1e-5);
  });
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  _assertTimelineParity(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("street shade installation painted SVG spans match preflight across proposal, installed, and hidden-balance modes", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 36, 66, 96, 120, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });

  const hiddenMarkup = fixtures.render(
    preset,
    stockContracts[preset].fixtures[5].input,
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="areaBalance"/);
});

test("street shade installation admits and paints all twelve primary face and weight instances", () => {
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

test("street shade installation admits Classic, throws on isolated direct paint, and rejects live-text drift", () => {
  const base = stockContracts[preset].defaultInput;
  const isolatedUnsupported: Input = {
    ...base,
    copy: { ...base.copy, disclaimer: "Schematic layout 界" },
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
  }, /copy\.disclaimer/);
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
            createElement(SceneLabel, {
              slotId: "copy.disclaimer",
              text: "Drifted live text",
            }),
          ),
        ),
      }),
    );
  }, /invalid-input slotContext/);
});
