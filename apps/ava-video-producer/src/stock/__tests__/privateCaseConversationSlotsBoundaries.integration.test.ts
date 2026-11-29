/** Private Case Conversation face, glyph, corner, and text clearance bounds. */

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
import type { Input } from "../presets/PrivateCaseConversation/PrivateCaseConversation.schema";

const preset = "private-case-conversation";

function _createClearInput(base: Readonly<Input>): Input {
  return {
    ...base,
    people: base.people.map((person) => {
      return person.role === "supporter" ? { ...person, label: "" } : person;
    }),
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
              default: "$atomic.strokeWidth.extreme",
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

test("private case conversation admits JetBrains Mono and rejects Inter on the example header boundary", () => {
  const base = _createClearInput(stockContracts[preset].defaultInput);
  const boundaryInput: Input = {
    ...base,
    copy: { ...base.copy, example: "W".repeat(38) },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    weight: 700,
    letterSpacing: 0.25,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    letterSpacing: 0.25,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "copy.example", "line-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /copy\.example/);
});

test("private case conversation detects participant glyph head collision below three-line role label", () => {
  const base = _createClearInput(stockContracts[preset].defaultInput);
  const threeLineLabel = `${"W".repeat(7)} ${"W".repeat(7)} ${"W".repeat(7)}`;
  const stackedInput: Input = {
    ...base,
    people: base.people.map((person) => {
      return person.role === "participant"
        ? { ...person, label: threeLineLabel }
        : person;
    }),
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.3,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.9,
    weight: 700,
    letterSpacing: 0.3,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "people.0.label", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  const bounds = _getBounds(stackedInput, tall, "people.0.label");
  assert.ok(Math.abs(bounds.y + bounds.height - 267.75) < 1e-6);
});

test("private case conversation enforces obstacle-free vertical clearance between roomLabels.meeting and participant label", () => {
  const base = _createClearInput(stockContracts[preset].defaultInput);
  const stackedInput: Input = {
    ...base,
    roomLabels: {
      ...base.roomLabels,
      meeting: `${"W".repeat(13)} ${"W".repeat(12)}`,
    },
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.8,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.5,
    weight: 700,
    letterSpacing: 0.4,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "roomLabels.meeting", "height-overflow") &&
      _hasIssue(tallReport, "people.0.label", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /roomLabels\.meeting|people\.0\.label/);
});

test("private case conversation enforces symmetric transitive clearance across a whitespace roomLabels.meeting peer", () => {
  const base = _createClearInput(stockContracts[preset].defaultInput);
  const sameTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 4.2,
    weight: 700,
    letterSpacing: 0.4,
  });
  const control: Input = {
    ...base,
    requestLabel: "Ask",
    roomLabels: { meeting: " ", waiting: "Wait" },
    copy: { example: "Note", acknowledgement: " ", hold: "Hold" },
    people: base.people.map((person) => {
      return person.role === "supporter"
        ? { ...person, label: "" }
        : { ...person, label: "A" };
    }),
  };
  const colliding: Input = {
    ...control,
    requestLabel: `${"W".repeat(12)} ${"W".repeat(12)} ${"W".repeat(12)}`,
  };
  assert.equal(fixtures.report(preset, control, sameTheme).ok, true);
  const failReport = fixtures.report(preset, colliding, sameTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "requestLabel", "height-overflow") &&
      _hasIssue(failReport, "people.0.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
});

test("private case conversation clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeOverflowTheme();
  [stockContracts[preset].defaultInput, dense].forEach((input) => {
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
    assert.equal(report.ok, false);
    assert.deepEqual(
      report.issues.filter(propEq("reason", "invalid-input")),
      [],
    );
  });
});
