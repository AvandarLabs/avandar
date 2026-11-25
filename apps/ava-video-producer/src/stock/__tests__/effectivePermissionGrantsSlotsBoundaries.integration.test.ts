/** Effective Permission Grants face, marker stroke, and transitive bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PermissionVolumeExpertiseRecognitionFixtures as fixtures } from "./PermissionVolumeExpertiseRecognitionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/EffectivePermissionGrants/EffectivePermissionGrants.schema";

const preset = "effective-permission-grants";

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
  input: Input,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("effective permission grants admits JetBrains Mono and rejects Inter on the same rank face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    labels: {
      ...base.labels,
      admin: "WWWWWWWWW WWWWWWWWW WWWWWW",
    },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2,
    weight: 700,
    letterSpacing: 0.35,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2,
    weight: 700,
    letterSpacing: 0.35,
  });

  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });

  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "labels.admin", "height-overflow") ||
      _hasIssue(interReport, "labels.admin", "line-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /labels\.admin/);
});

test("effective permission grants tightens result label clearance against scaled result marker stroke", () => {
  const noneBase = stockContracts[preset].fixtures[4].input;
  const input: Input = {
    ...noneBase,
    labels: { ...noneBase.labels, none: "WWWWWWWWWWWW" },
  };
  const controlSource = fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { thin: 1 },
            multiplier: { one: 1 },
          },
          semantic: {
            stroke: {
              emphasis: "$atomic.strokeWidth.thin",
              scale: "$atomic.multiplier.one",
            },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  stroke: "$spacing.10",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
  const heavySource = fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { heavy: 12 },
            multiplier: { triple: 3 },
          },
          semantic: {
            stroke: {
              emphasis: "$atomic.strokeWidth.heavy",
              scale: "$atomic.multiplier.triple",
            },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  stroke: "$spacing.10",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
  const controlReport = fixtures.report(preset, input, controlSource);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const controlBounds = _getBounds(input, controlSource, "result.label");
  const heavyBounds = _getBounds(input, heavySource, "result.label");
  assert.ok(
    heavyBounds.y > controlBounds.y,
    "scaled emphasis stroke on the result marker tightens result.label top clearance",
  );
  const heavyReport = fixtures.report(preset, input, heavySource);
  assert.equal(heavyReport.ok, false);
  assert.ok(
    _hasIssue(heavyReport, "result.label", "height-overflow"),
    JSON.stringify(heavyReport.issues),
  );
});

test("effective permission grants enforces transitive rank clearance across whitespace intermediate role", () => {
  const base = stockContracts[preset].defaultInput;
  const whitespaceEditor: Input = {
    ...base,
    labels: {
      ...base.labels,
      admin: "WWWWWW WWWWWW WWWWWW WWWWW",
      editor: " ",
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const controlReport = fixtures.report(
    preset,
    whitespaceEditor,
    compactSource,
  );
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const adminBounds = _getBounds(whitespaceEditor, tallSource, "labels.admin");
  const viewerBounds = _getBounds(
    whitespaceEditor,
    tallSource,
    "labels.viewer",
  );
  assert.ok(
    adminBounds.y + adminBounds.height < 355 && viewerBounds.y > 175,
    "transitive clearance binds labels.admin and labels.viewer across whitespace labels.editor",
  );
});
