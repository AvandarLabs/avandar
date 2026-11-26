/** Interpreted Case Dialogue face, corner, layout, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  TextFitReport,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/InterpretedCaseDialogue/InterpretedCaseDialogue.schema";

const preset = "interpreted-case-dialogue";

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _getSlot(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slotId: string,
): TextSlot {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot, slotId);
  return slot;
}

function _patchCornerProfile(
  cardRadius: string,
  scale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    font: "figtreeStudio",
    patch: {
      radius: { selectedCard: cardRadius },
      other: {
        video: {
          atomic: { multiplier: { selected: scale } },
          semantic: {
            corner: {
              card: "$radius.selectedCard",
              scale: "$atomic.multiplier.selected",
            },
          },
        },
      },
    },
  });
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
              hairline: "$atomic.strokeWidth.extreme",
              emphasis: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
            corner: { scale: "$atomic.multiplier.extreme" },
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

test("interpreted case dialogue admits JetBrains Mono and rejects Inter on bubble bottom overflow", () => {
  const base = stockContracts[preset].defaultInput;
  const text = `${"W".repeat(11)} ${"W".repeat(11)} ${"W".repeat(11)} ${"W".repeat(12)}`;
  const boundaryInput: Input = {
    ...base,
    turns: [{ ...base.turns[0], originalText: text }, base.turns[1]],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.55,
    weight: 700,
    letterSpacing: 0.25,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.55,
    weight: 700,
    letterSpacing: 0.25,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "turns.0.original.text", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /turns\.0\.original\.text/);
});

test("interpreted case dialogue applies rounded-rect corner inset and switches paired vs stacked coordinates", () => {
  const pairedInput = stockContracts[preset].defaultInput;
  const stackedInput: Input = { ...pairedInput, bubbleLayout: "stacked" };
  const baseSource = _patchCornerProfile("8px", 1);
  const wideCornerSource = _patchCornerProfile("40px", 3);
  const pairedInterp = _getSlot(
    pairedInput,
    baseSource,
    "turns.0.interpreted.speaker",
  );
  const stackedInterp = _getSlot(
    stackedInput,
    baseSource,
    "turns.0.interpreted.speaker",
  );
  assert.equal(pairedInterp.x, 535);
  assert.equal(pairedInterp.y, 150);
  assert.equal(stackedInterp.x, 73);
  assert.equal(stackedInterp.y, 325);
  assert.equal(fixtures.report(preset, pairedInput, baseSource).ok, true);
  const cornerReport = fixtures.report(preset, pairedInput, wideCornerSource);
  assert.equal(cornerReport.ok, false);
  assert.ok(
    _hasIssue(cornerReport, "turns.0.original.speaker", "word-overflow"),
    JSON.stringify(cornerReport.issues),
  );
});

test("interpreted case dialogue enforces symmetric obstacle-free clearance between speaker and language", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedSpeakerInput: Input = {
    ...base,
    people: {
      ...base.people,
      participant: `${"W".repeat(12)} ${"W".repeat(11)}`,
    },
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.35,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.35,
  });
  assert.equal(fixtures.report(preset, stackedSpeakerInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedSpeakerInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "turns.0.original.speaker", "height-overflow") &&
      _hasIssue(tallReport, "turns.0.original.language", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedSpeakerInput, tall, 150);
  }, /turns\.0\.original\.speaker|turns\.0\.original\.language/);
});

test("interpreted case dialogue clears across a whitespace language peer on the same theme", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.patchDataText({
    font: "inter",
    lineHeight: 5.5,
    weight: 700,
    letterSpacing: 0.35,
  });
  const passingControl: Input = {
    ...base,
    languages: { ...base.languages, participant: " " },
    people: { ...base.people, participant: "Short" },
  };
  const failingPeer: Input = {
    ...passingControl,
    people: {
      ...passingControl.people,
      participant: `${"W".repeat(12)} ${"W".repeat(11)}`,
    },
  };
  assert.equal(fixtures.report(preset, passingControl, source).ok, true);
  const failed = fixtures.report(preset, failingPeer, source);
  assert.equal(failed.ok, false);
  assert.ok(
    _hasIssue(failed, "turns.0.original.speaker", "height-overflow") &&
      _hasIssue(failed, "turns.0.original.text", "height-overflow"),
    JSON.stringify(failed.issues),
  );
});

test("interpreted case dialogue clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const changed = stockContracts[preset].fixtures[3].input;
  const extremeSource = _patchExtremeOverflowTheme();
  [stockContracts[preset].defaultInput, changed].forEach((input) => {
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
      report.issues.filter((issue) => {
        return issue.reason === "invalid-input";
      }),
      [],
    );
  });
});
