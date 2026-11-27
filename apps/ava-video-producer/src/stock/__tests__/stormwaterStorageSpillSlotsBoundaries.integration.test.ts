/** Stormwater Storage Spill face, obstacle, stroke, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { getStormwaterClearanceRelations } from "../presets/StormwaterStorageSpill/getStormwaterStorageSpillTextSlots/getStormwaterClearanceRelations";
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
import type { Input } from "../presets/StormwaterStorageSpill/StormwaterStorageSpill.schema";

const preset = "stormwater-storage-spill";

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

function _patchBasinStroke(scale: number, emphasis: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 1.8,
    weight: 700,
    patch: {
      other: {
        video: {
          atomic: {
            multiplier: { selected: scale },
            strokeWidth: { emphasisSelected: emphasis },
            letterSpacing: { selected: 0.4 },
          },
          semantic: {
            stroke: {
              scale: "$atomic.multiplier.selected",
              emphasis: "$atomic.strokeWidth.emphasisSelected",
            },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.selected",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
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

function _patchExtremeTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 5,
    weight: 700,
    letterSpacing: 0.4,
    strokeWidth: 12,
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { extreme: 12 },
            multiplier: { extreme: 3 },
          },
          semantic: {
            stroke: {
              emphasis: "$atomic.strokeWidth.extreme",
              heavy: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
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
        y: slot.slotId === "copy.capacity" ? 42 : slot.y,
        availableBounds: STOCK_TEXT_CANVAS,
      };
    });
  return getTextFitReportFromContent({
    item: preset,
    revision: 0,
    slots: withStockTextClearance(
      peerSlots,
      getStormwaterClearanceRelations(input),
    ),
  });
}

function _assertPassAndReject(options: Readonly<PassRejectOptions>): void {
  const { input, passSource, failSource, expectedSlots, frame } = options;
  const failInput = options.failInput ?? input;
  assert.equal(fixtures.report(preset, input, passSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, passSource, frame);
  });
  const failReport = fixtures.report(preset, failInput, failSource);
  assert.equal(failReport.ok, false);
  expectedSlots.forEach((slotId) => {
    assert.ok(_hasIssue(failReport, slotId, "height-overflow"));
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

test("stormwater storage spill admits JetBrains Mono and rejects Inter on the location header face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    boundary: { ...base.boundary, locationLabel: "W".repeat(42) },
  };
  _assertPassAndReject({
    input: boundaryInput,
    passSource: fixtures.patchDataText({
      font: "jetbrainsMono",
      weight: 700,
      lineHeight: 3.0,
    }),
    failSource: fixtures.patchDataText({
      font: "inter",
      weight: 700,
      lineHeight: 3.0,
    }),
    expectedSlots: ["boundary.locationLabel", "decision.actorLabel"],
    frame: 150,
  });
});

test("stormwater storage spill enforces obstacle-free vertical clearance between destination label and amount", () => {
  const base = stockContracts[preset].defaultInput;
  const tallLabelInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      infiltration: "WWWWWWWWWW WWWWWWWWWW WWWWWWWW",
    },
  };
  _assertPassAndReject({
    input: tallLabelInput,
    passSource: fixtures.patchDataText({
      font: "inter",
      weight: 700,
      letterSpacing: 0.2,
      lineHeight: 1.5,
    }),
    failSource: fixtures.patchDataText({
      font: "inter",
      weight: 700,
      letterSpacing: 0.2,
      lineHeight: 2.4,
    }),
    expectedSlots: ["copy.infiltration", "destinations.infiltration.amount"],
    frame: 150,
  });
});

test("stormwater storage spill skips whitespace actor peer transitively across location and capacity", () => {
  const base = stockContracts[preset].defaultInput;
  const style = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
  });
  const pairedInput: Input = {
    ...base,
    boundary: { ...base.boundary, locationLabel: "W".repeat(20) },
    decision: { ...base.decision, actorLabel: " " },
  };
  const openInput: Input = {
    ...pairedInput,
    copy: { ...pairedInput.copy, capacity: " " },
  };
  assert.equal(fixtures.report(preset, pairedInput, style).ok, true);
  const openLoc = _getBounds(openInput, style, "boundary.locationLabel");
  const pairedLoc = _getBounds(pairedInput, style, "boundary.locationLabel");
  assert.ok(pairedLoc.y + pairedLoc.height < openLoc.y + openLoc.height);
  const colliding = _checkWhitespacePeerCollision(pairedInput, style);
  assert.equal(colliding.ok, false);
  assert.ok(_hasIssue(colliding, "boundary.locationLabel", "height-overflow"));
  assert.ok(_hasIssue(colliding, "copy.capacity", "height-overflow"));
});

test("stormwater storage spill rejects capacity text colliding with scaled basin wall while admitting standard stroke", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedCapacityInput: Input = {
    ...base,
    detentionCapacityM3: 10000,
    copy: { ...base.copy, unit: "WWWWWWWW" },
  };
  const lightStroke = _patchBasinStroke(1, 3);
  const heavyStroke = _patchBasinStroke(3, 4);
  const lightBounds = _getBounds(
    wrappedCapacityInput,
    lightStroke,
    "detentionCapacityM3",
  );
  const heavyBounds = _getBounds(
    wrappedCapacityInput,
    heavyStroke,
    "detentionCapacityM3",
  );
  assert.ok(
    heavyBounds.y + heavyBounds.height < lightBounds.y + lightBounds.height &&
      heavyBounds.y + heavyBounds.height <= 224,
  );
  _assertPassAndReject({
    input: wrappedCapacityInput,
    passSource: lightStroke,
    failSource: heavyStroke,
    expectedSlots: ["detentionCapacityM3"],
    frame: 150,
  });
});

test("stormwater storage spill clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeTheme();
  assert.ok(
    fixtures.slots(preset, dense, extremeSource).every((slot) => {
      return (
        !slot.availableBounds ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );
  const report = fixtures.report(preset, dense, extremeSource);
  assert.equal(report.ok, false);
  assert.equal(
    report.issues.some((issue) => {
      return issue.reason === "invalid-input";
    }),
    false,
  );
  assert.throws(() => {
    return fixtures.render(preset, dense, extremeSource, 150);
  });
});
