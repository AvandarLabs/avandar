/** Custody Transfer face, obstacle, stroke, and clearance bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { fixtures as custodyFixtures } from "../presets/CustodyTransfer/CustodyTransfer.fixtures";
import {
  getCustodyThemeMetrics,
  getCustodyTimelineFromTheme,
} from "../presets/CustodyTransfer/CustodyTransferTextGeometry";
import { getCustodyObstaclesForPose } from "../presets/CustodyTransfer/getCustodyTransferTextSlots/getCustodyObstaclesForPose";
import { stockContracts } from "../registry/stockContracts";
import { CustodyDashboardApertureDetourFixtures as fixtures } from "./CustodyDashboardApertureDetourFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/CustodyTransfer/CustodyTransfer.schema";

const preset = "custody-transfer";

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

type PassRejectOptions = {
  input: Readonly<Input>;
  failInput?: Readonly<Input>;
  passSource: VideoThemeSource;
  failSource: VideoThemeSource;
  expectedSlots: readonly string[];
  frame: number;
};

function _patchStroke(scale: number, emphasis?: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            multiplier: { selected: scale },
            ...(emphasis !== undefined
              ? { strokeWidth: { emphasisMax: emphasis } }
              : {}),
          },
          semantic: {
            stroke: {
              scale: "$atomic.multiplier.selected",
              ...(emphasis !== undefined
                ? { emphasis: "$atomic.strokeWidth.emphasisMax" }
                : {}),
            },
          },
        },
      },
    },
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

test("custody transfer admits JetBrains Mono and rejects Inter on the same detail face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    object: { ...base.object, details: ["W".repeat(24), "Crate labels"] },
  };
  _assertPassAndReject({
    input: boundaryInput,
    passSource: fixtures.patchDataText({
      font: "jetbrainsMono",
      lineHeight: 2.0,
      weight: 700,
      letterSpacing: 0.25,
    }),
    failSource: fixtures.patchDataText({
      font: "inter",
      lineHeight: 2.0,
      weight: 700,
      letterSpacing: 0.25,
    }),
    expectedSlots: ["object.details.0", "object.details.1"],
    frame: 150,
  });
});

test("custody transfer enforces obstacle-free vertical clearance between status and object label", () => {
  const base = stockContracts[preset].defaultInput;
  const tallStatusInput: Input = {
    ...base,
    copy: { ...base.copy, offered: "W".repeat(30) },
  };
  _assertPassAndReject({
    input: tallStatusInput,
    passSource: fixtures.patchDataText({
      font: "inter",
      lineHeight: 1.25,
      weight: 700,
      letterSpacing: 0.4,
    }),
    failSource: fixtures.patchDataText({
      font: "inter",
      lineHeight: 2.0,
      weight: 700,
      letterSpacing: 0.4,
    }),
    expectedSlots: ["copy.offered", "object.label"],
    frame: 36,
  });
});

test("custody transfer tightens holder and detail bounds against scaled bracket and object strokes", () => {
  const base = stockContracts[preset].defaultInput;
  const detailInput: Input = {
    ...base,
    object: {
      ...base.object,
      details: ["W".repeat(28), "B", "W".repeat(28)],
    },
  };
  const baseSource = _patchStroke(1);
  const heavySource = _patchStroke(3);

  assert.equal(fixtures.report(preset, detailInput, baseSource).ok, true);
  assert.equal(fixtures.report(preset, detailInput, heavySource).ok, true);

  const detailBase = _getBounds(detailInput, baseSource, "object.details.0");
  const detailHeavy = _getBounds(detailInput, heavySource, "object.details.0");
  assert.ok(
    detailHeavy.x > detailBase.x &&
      detailHeavy.x + detailHeavy.width < detailBase.x + detailBase.width,
    `expected heavy stroke to tighten left/right around detail: ${JSON.stringify({ detailBase, detailHeavy })}`,
  );
});

function _patchCrowdedSupportTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 2.3,
    patch: {
      lineHeights: { selected: "2.3" },
      other: {
        video: {
          atomic: { multiplier: { triple: 3 }, strokeWidth: { text: 6 } },
          semantic: {
            stroke: { scale: "$atomic.multiplier.triple" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  stroke: "$atomic.strokeWidth.text",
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

function _getSealMaxY(
  input: Readonly<Input>,
  source: VideoThemeSource,
): number {
  const theme = makeResolvedVideoThemeFromSource(source);
  const pose = getCustodyTimelineFromTheme(input, theme)[150];
  assert.ok(pose);
  const metrics = getCustodyThemeMetrics(theme);
  const sealBoxes = getCustodyObstaclesForPose(input, pose, metrics).filter(
    (box) => {
      return box.xMin >= 870 && box.yMin < 260;
    },
  );
  return sealBoxes.length > 0
    ? Math.max(
        ...sealBoxes.map((box) => {
          return box.yMax;
        }),
      )
    : -1;
}

test("custody transfer rejects detail overflow into scaled support bar while admitting a shorter control", () => {
  const base = stockContracts[preset].defaultInput;
  const crowdedTheme = _patchCrowdedSupportTheme();
  _assertPassAndReject({
    input: { ...base, object: { ...base.object, details: ["Short"] } },
    failInput: {
      ...base,
      object: {
        ...base.object,
        details: ["A", "B", "WWWWWWWWWWWWWWWWWWWWWWWW"],
      },
    },
    passSource: crowdedTheme,
    failSource: crowdedTheme,
    expectedSlots: ["object.details.2"],
    frame: 150,
  });
});

test("custody transfer clamps overlapping cleared bounds and reports height-overflow on dense input", () => {
  const denseFixture = custodyFixtures.find((item) => {
    return item.id === "dense";
  });
  assert.ok(denseFixture);
  const extremeSource = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    lineHeight: 3.0,
    letterSpacing: 0.4,
    strokeWidth: 12,
  });
  const report = fixtures.report(preset, denseFixture.input, extremeSource);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "object.details.0", "height-overflow"),
    JSON.stringify(report.issues),
  );
  assert.equal(
    report.issues.every((issue) => {
      return issue.reason !== "invalid-input";
    }),
    true,
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, denseFixture.input, extremeSource, 150);
  }, /object\.details\.0/);
});

test("custody transfer extends the checkmark miter box below the seal circle under max emphasis stroke", () => {
  const base = stockContracts[preset].defaultInput;
  const heavySealSource = _patchStroke(3, 12);
  const metrics = getCustodyThemeMetrics(
    makeResolvedVideoThemeFromSource(heavySealSource),
  );
  const waitingMaxY = _getSealMaxY(
    { ...base, outcome: "awaiting-acceptance" },
    heavySealSource,
  );
  const acceptedMaxY = _getSealMaxY(base, heavySealSource);
  assert.equal(waitingMaxY, -1);
  assert.equal(metrics.emphasisHalf, 18);
  assert.ok(Math.abs(acceptedMaxY - 265.716) < 0.01, `got ${acceptedMaxY}`);
  assert.ok(acceptedMaxY - (252 + metrics.objectHalf) > 10.5);
  assert.equal(fixtures.report(preset, base, heavySealSource).ok, true);
});
