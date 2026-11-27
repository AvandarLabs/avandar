/** Specimen Aliquot Balance face, obstacle, stroke, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { getSpecimenClearanceRelations } from "../presets/SpecimenAliquotBalance/getSpecimenAliquotBalanceTextSlots/getSpecimenClearanceRelations";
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
import type { Input } from "../presets/SpecimenAliquotBalance/SpecimenAliquotBalance.schema";

const preset = "specimen-aliquot-balance";

type PassRejectOptions = {
  input: Readonly<Input>;
  failInput?: Readonly<Input>;
  passSource: VideoThemeSource;
  failSource: VideoThemeSource;
  expectedSlots: readonly string[];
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

function _patchTubeStroke(
  scale: number,
  defaultStroke: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            multiplier: { selected: scale },
            strokeWidth: { selected: defaultStroke },
          },
          semantic: {
            stroke: {
              scale: "$atomic.multiplier.selected",
              default: "$atomic.strokeWidth.selected",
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
              default: "$atomic.strokeWidth.extreme",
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
        y: slot.slotId === "copy.parentVolume" ? 132 : slot.y,
        availableBounds: STOCK_TEXT_CANVAS,
      };
    });
  return getTextFitReportFromContent({
    item: preset,
    revision: 0,
    slots: withStockTextClearance(
      peerSlots,
      getSpecimenClearanceRelations(input),
    ),
  });
}

function _assertPassAndReject(options: Readonly<PassRejectOptions>): void {
  const { input, passSource, failSource, expectedSlots, frame } = options;
  const failInput = options.failInput ?? input;
  const passReport = fixtures.report(preset, input, passSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, passSource, frame);
  });
  const failReport = fixtures.report(preset, failInput, failSource);
  assert.equal(failReport.ok, false);
  expectedSlots.forEach((slotId) => {
    assert.ok(
      _hasIssue(failReport, slotId, "height-overflow"),
      JSON.stringify(failReport.issues),
    );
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

test("specimen aliquot balance admits JetBrains Mono and rejects Inter on the parent label face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    parent: { ...base.parent, label: "W".repeat(24) },
  };
  _assertPassAndReject({
    input: boundaryInput,
    passSource: fixtures.patchDataText({
      font: "jetbrainsMono",
      weight: 700,
      lineHeight: 2.0,
    }),
    failSource: fixtures.patchDataText({
      font: "inter",
      weight: 700,
      lineHeight: 2.0,
    }),
    expectedSlots: ["parent.label", "parent.id"],
    frame: 150,
  });
});

test("specimen aliquot balance enforces obstacle-free vertical clearance between stacked ledger labels", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedLedgerInput: Input = {
    ...base,
    copy: { ...base.copy, source: "W".repeat(42) },
  };
  _assertPassAndReject({
    input: stackedLedgerInput,
    passSource: fixtures.patchDataText({
      font: "inter",
      weight: 700,
      lineHeight: 1.5,
    }),
    failSource: fixtures.patchDataText({
      font: "inter",
      weight: 700,
      lineHeight: 3.5,
    }),
    expectedSlots: ["copy.source", "copy.tubes"],
    frame: 150,
  });
});

test("specimen aliquot balance skips whitespace ledger peer transitively across both sides", () => {
  const base = stockContracts[preset].defaultInput;
  const style = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
  });
  const pairedInput: Input = {
    ...base,
    copy: { ...base.copy, source: "W".repeat(24), tubes: " " },
  };
  const openInput: Input = {
    ...pairedInput,
    copy: {
      ...pairedInput.copy,
      parentVolume: " ",
      transferred: " ",
      remainder: " ",
    },
  };
  assert.equal(fixtures.report(preset, pairedInput, style).ok, true);
  const openSource = _getBounds(openInput, style, "copy.source");
  const pairedSource = _getBounds(pairedInput, style, "copy.source");
  assert.ok(
    pairedSource.y + pairedSource.height < openSource.y + openSource.height,
  );
  const colliding = _checkWhitespacePeerCollision(pairedInput, style);
  assert.equal(colliding.ok, false);
  assert.ok(_hasIssue(colliding, "copy.source", "height-overflow"));
  assert.ok(_hasIssue(colliding, "copy.parentVolume", "height-overflow"));
});

test("specimen aliquot balance rejects parent volume intrusion from scaled tube stroke while admitting lighter stroke", () => {
  const base = stockContracts[preset].defaultInput;
  const lightStroke = _patchTubeStroke(1, 12);
  const heavyStroke = _patchTubeStroke(3, 12);
  const lightBounds = _getBounds(base, lightStroke, "parent.volume");
  const heavyBounds = _getBounds(base, heavyStroke, "parent.volume");
  assert.ok(
    heavyBounds.y > lightBounds.y && heavyBounds.y >= 296,
    JSON.stringify({ lightBounds, heavyBounds }),
  );
  _assertPassAndReject({
    input: base,
    passSource: lightStroke,
    failSource: heavyStroke,
    expectedSlots: ["parent.volume"],
    frame: 150,
  });
});

test("specimen aliquot balance clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const latinDense: Input = {
    ...stockContracts[preset].fixtures[2].input,
    parent: {
      ...stockContracts[preset].fixtures[2].input.parent,
      id: "source-0",
    },
  };
  const extremeSource = _patchExtremeTheme();
  const slots = fixtures.slots(preset, latinDense, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );
  const report = fixtures.report(preset, latinDense, extremeSource);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
  assert.throws(() => {
    return fixtures.render(preset, latinDense, extremeSource, 150);
  });
});
