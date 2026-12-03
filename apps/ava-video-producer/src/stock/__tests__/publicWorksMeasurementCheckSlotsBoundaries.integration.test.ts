/** Public Works Measurement Check face, outline, leader, and text bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PublicWorksMeasurementCheck/PublicWorksMeasurementCheck.schema";

const preset = "public-works-measurement-check";

function _createClearObserversInput(base: Readonly<Input>): Input {
  return {
    ...base,
    observers: [
      { ...base.observers[0], label: "" },
      { ...base.observers[1], label: "" },
    ],
  };
}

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

function _patchExtremeOverflowTheme(): VideoThemeSource {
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
              emphasis: "$atomic.strokeWidth.extreme",
              heavy: "$atomic.strokeWidth.extreme",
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

test("public works measurement check admits JetBrains Mono and rejects Inter on sourceLabel boundary", () => {
  const base = _createClearObserversInput(stockContracts[preset].defaultInput);
  const boundaryInput: Input = {
    ...base,
    specification: { ...base.specification, length: 8 },
    observation: { ...base.observation, sourceLabel: "W".repeat(30) },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.35,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.35,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "observation.sourceLabel", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /observation\.sourceLabel/);
});

test("public works measurement check detects promised outline collision below wrapped sourceLabel", () => {
  const base = _createClearObserversInput(stockContracts[preset].defaultInput);
  const wrappedSource = `${"W".repeat(14)} ${"W".repeat(14)}`;
  const shortOutline: Input = {
    ...base,
    specification: { ...base.specification, length: 4 },
    observation: {
      ...base.observation,
      length: 4,
      sourceLabel: wrappedSource,
    },
  };
  const longOutline: Input = {
    ...shortOutline,
    specification: { ...shortOutline.specification, length: 8 },
  };
  const source = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.35,
  });
  assert.equal(fixtures.report(preset, shortOutline, source).ok, true);
  const longReport = fixtures.report(preset, longOutline, source);
  assert.equal(longReport.ok, false);
  assert.ok(
    _hasIssue(longReport, "observation.sourceLabel", "height-overflow"),
    JSON.stringify(longReport.issues),
  );
  const bounds = _getBounds(longOutline, source, "observation.sourceLabel");
  assert.ok(Math.abs(bounds.y + bounds.height - 265.5) < 1e-6);
});

test("public works measurement check enforces obstacle-free vertical clearance between specification headings", () => {
  const base = stockContracts[preset].fixtures[1].input;
  const stackedInput: Input = {
    ...base,
    labels: {
      ...base.labels,
      specification: `${"W".repeat(10)} ${"W".repeat(10)} ${"W".repeat(10)}`,
    },
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.25,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.8,
    weight: 700,
    letterSpacing: 0.25,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "labels.specification", "height-overflow") &&
      _hasIssue(tallReport, "specification.label", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /labels\.specification|specification\.label/);
});

test("public works measurement check enforces transitive clearance across a whitespace specification.label peer", () => {
  const base = stockContracts[preset].fixtures[1].input;
  const sameTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 4.1,
    weight: 700,
    letterSpacing: 0.3,
  });
  const control: Input = {
    ...base,
    labels: {
      example: "Ex",
      specification: "Spec",
      observation: "Obs",
      difference: "Diff",
    },
    specification: { ...base.specification, label: " ", unit: "m" },
    observation: { ...base.observation, label: "O", sourceLabel: "S" },
  };
  const colliding: Input = {
    ...control,
    labels: {
      ...control.labels,
      specification: `${"W".repeat(10)} ${"W".repeat(10)} ${"W".repeat(10)}`,
    },
  };
  assert.equal(fixtures.report(preset, control, sameTheme).ok, true);
  const failReport = fixtures.report(preset, colliding, sameTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "labels.specification", "height-overflow") &&
      _hasIssue(failReport, "specification.length", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
});

test("public works measurement check clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const extremeSource = _patchExtremeOverflowTheme();
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
  ].forEach((input, index) => {
    const slots = fixtures.slots(preset, input, extremeSource);
    assert.ok(
      slots.every((slot) => {
        return (
          slot.availableBounds === undefined ||
          (slot.availableBounds.width >= 0.01 &&
            slot.availableBounds.height >= 0.01)
        );
      }),
    );
    const report = fixtures.report(preset, input, extremeSource);
    if (index === 0) {
      assert.equal(report.ok, false);
    }
    assert.deepEqual(
      report.issues.filter(propEq("reason", "invalid-input")),
      [],
    );
  });
});
