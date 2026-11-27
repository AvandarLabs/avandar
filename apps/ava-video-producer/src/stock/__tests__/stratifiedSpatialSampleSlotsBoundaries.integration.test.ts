/** Stratified Spatial Sample face, miter, badge, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { getStratifiedClearanceRelations } from "../presets/StratifiedSpatialSample/getStratifiedSpatialSampleTextSlots/getStratifiedClearanceRelations";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../primitives/stockTextSlots";
import { stockContracts } from "../registry/stockContracts";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/StratifiedSpatialSample/StratifiedSpatialSample.schema";

const preset = "stratified-spatial-sample";

type PassRejectOptions = {
  input: Readonly<Input>;
  failInput?: Readonly<Input>;
  passSource: VideoThemeSource;
  failSource: VideoThemeSource;
  expectedSlots: readonly string[];
  reason: string;
  frame: number;
};

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _getBounds(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _patchOutlineStroke(scale: number, outline: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            multiplier: { selected: scale },
            strokeWidth: { selected: outline },
          },
          semantic: {
            stroke: {
              scale: "$atomic.multiplier.selected",
              outline: "$atomic.strokeWidth.selected",
            },
          },
        },
      },
    },
  });
}

function _patchExtremeTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 5,
    patch: {
      lineHeights: { selected: "5" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { extreme: 12 },
            multiplier: { extreme: 3 },
          },
          semantic: {
            stroke: {
              outline: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
                  stroke: "$atomic.strokeWidth.extreme",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
}

function _checkWhitespacePeerCollision(
  input: Readonly<Input>,
  source: VideoThemeSource,
): TextFitReport {
  const peerSlots: TextSlot[] = fixtures
    .slots(preset, input, source)
    .map((slot) => {
      return {
        ...slot,
        y: slot.slotId === "strata.0.fraction" ? 45 : slot.y,
        availableBounds: STOCK_TEXT_CANVAS,
      };
    });
  return getTextFitReportFromContent({
    item: preset,
    revision: 0,
    slots: withStockTextClearance(
      peerSlots,
      getStratifiedClearanceRelations(input),
    ),
  });
}

function _assertPassAndReject(options: Readonly<PassRejectOptions>): void {
  const { input, passSource, failSource, expectedSlots, reason, frame } =
    options;
  const failInput = options.failInput ?? input;
  assert.equal(fixtures.report(preset, input, passSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, passSource, frame);
  });
  const failReport = fixtures.report(preset, failInput, failSource);
  assert.equal(failReport.ok, false);
  expectedSlots.forEach((slotId) => {
    assert.ok(_hasIssue(failReport, slotId, reason));
  });
  const pattern = expectedSlots
    .map((id) => {
      return id.replaceAll(".", "\\.");
    })
    .join("|");
  assert.throws(() => {
    return fixtures.render(preset, failInput, failSource, frame);
  }, new RegExp(pattern));
}

test("stratified spatial sample admits Figtree and rejects Inter on the single-line site label face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    sites: base.sites.map((site, index) => {
      return index === 0 ? { ...site, label: "W".repeat(20) } : site;
    }),
  };
  _assertPassAndReject({
    input: boundaryInput,
    passSource: fixtures.patchDataText({
      font: "figtreeStudio",
      weight: 700,
      letterSpacing: 0.15,
    }),
    failSource: fixtures.patchDataText({
      font: "inter",
      weight: 700,
      letterSpacing: 0.15,
    }),
    expectedSlots: ["sites.0.label"],
    reason: "line-overflow",
    frame: 150,
  });
});

test("stratified spatial sample enforces obstacle-free vertical clearance between stratum label and fraction", () => {
  const base = stockContracts[preset].defaultInput;
  const tallLabelInput: Input = {
    ...base,
    strata: base.strata.map((stratum, index) => {
      return index === 0 ? { ...stratum, label: "W".repeat(24) } : stratum;
    }),
  };
  _assertPassAndReject({
    input: tallLabelInput,
    passSource: fixtures.patchDataText({
      font: "inter",
      weight: 700,
      letterSpacing: 0.35,
      lineHeight: 1.5,
    }),
    failSource: fixtures.patchDataText({
      font: "inter",
      weight: 700,
      letterSpacing: 0.35,
      lineHeight: 2.0,
    }),
    expectedSlots: ["strata.0.label", "strata.0.fraction"],
    reason: "height-overflow",
    frame: 150,
  });
});

test("stratified spatial sample skips whitespace stratum label transitively across context and fraction", () => {
  const base = stockContracts[preset].defaultInput;
  const style = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.8,
    weight: 700,
  });
  const pairedInput: Input = {
    ...base,
    strata: base.strata.map((stratum) => {
      return { ...stratum, label: " " };
    }),
  };
  assert.equal(fixtures.report(preset, pairedInput, style).ok, true);
  const colliding = _checkWhitespacePeerCollision(pairedInput, style);
  assert.equal(colliding.ok, false);
  assert.ok(_hasIssue(colliding, "copy.context", "height-overflow"));
  assert.ok(_hasIssue(colliding, "strata.0.fraction", "height-overflow"));
});

test("stratified spatial sample rejects stratum fraction intruded by an acute polygon miter under scaled outline stroke", () => {
  const base = stockContracts[preset].defaultInput;
  const spikedInput: Input = {
    ...base,
    strata: base.strata.map((stratum, index) => {
      return index === 0
        ? {
            ...stratum,
            polygon: [
              [3, 0],
              [4.6667, 10],
              [50, 10],
              [50, 95],
              [1, 95],
              [1.3333, 10],
            ],
          }
        : stratum;
    }),
  };
  const lightStroke = _patchOutlineStroke(1, 1.5);
  const heavyStroke = _patchOutlineStroke(3, 12);
  const lightBounds = _getBounds(spikedInput, lightStroke, "strata.0.fraction");
  const heavyBounds = _getBounds(spikedInput, heavyStroke, "strata.0.fraction");
  assert.ok(
    heavyBounds.height < lightBounds.height && heavyBounds.height <= 0.01,
    JSON.stringify({ lightBounds, heavyBounds }),
  );
  _assertPassAndReject({
    input: spikedInput,
    passSource: lightStroke,
    failSource: heavyStroke,
    expectedSlots: ["strata.0.fraction"],
    reason: "height-overflow",
    frame: 150,
  });
});

test("stratified spatial sample clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeTheme();
  const slots = fixtures.slots(preset, dense, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );
  const report = fixtures.report(preset, dense, extremeSource);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
  assert.throws(() => {
    return fixtures.render(preset, dense, extremeSource, 150);
  });
});
