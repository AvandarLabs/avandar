/** Interpreted Case Dialogue checked SVG paint parity across phases. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getDialogueTimelineFromTheme } from "../presets/InterpretedCaseDialogue/InterpretedCaseDialogueTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/InterpretedCaseDialogue/InterpretedCaseDialogue.schema";

const preset = "interpreted-case-dialogue";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _isSlotPaintedAtFrame(slotId: string, frame: number): boolean {
  if (slotId.startsWith("turns.0.original.")) {
    return frame > 24;
  }
  if (slotId.startsWith("turns.0.interpreted.")) {
    return frame > 44;
  }
  if (slotId.startsWith("turns.1.original.")) {
    return frame > 80;
  }
  if (slotId.startsWith("turns.1.interpreted.")) {
    return frame > 100;
  }
  return true;
}

function _assertLiveTimelineAgreement(
  source: VideoThemeSource,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const pose = getDialogueTimelineFromTheme(resolved)[frame];
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const liveFirst =
    motion.ramp(frame, 24, motion.chip) *
    (1 - motion.ramp(frame, 64, motion.chip));
  const liveSecond =
    motion.ramp(frame, 80, motion.chip) *
    (1 - motion.ramp(frame, 120, motion.chip));
  assert.ok(Math.abs(liveFirst - pose.first) < 1e-5);
  assert.ok(Math.abs(liveSecond - pose.second) < 1e-5);
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  _assertLiveTimelineAgreement(source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures
    .slots(preset, input, source)
    .filter((slot) => {
      return _isSlotPaintedAtFrame(slot.slotId, frame);
    })
    .forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
}

function _assertIsolatedThrow(
  input: Readonly<Input>,
  slotId: string,
  source: VideoThemeSource,
): void {
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.map((issue) => {
      return `${issue.slotId}:${issue.reason}`;
    }),
    [`${slotId}:unsupported-sequence`],
  );
  assert.throws(
    () => {
      return fixtures.renderDirect(preset, input, source, 150);
    },
    new RegExp(slotId.replaceAll(".", "\\.")),
  );
}

test("interpreted case dialogue painted SVG spans match preflight across paired, stacked, and hidden toggles", () => {
  const source = fixtures.theme("figtreeStudio");
  const base = stockContracts[preset].defaultInput;
  const stackedNoSightlines: Input = {
    ...base,
    showSightlines: false,
    bubbleLayout: "stacked",
  };
  [
    base,
    stackedNoSightlines,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 32, 55, 88, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("interpreted case dialogue admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 55);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("interpreted case dialogue isolates every checked label component and keeps Classic", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  const cases: ReadonlyArray<{ input: Input; slotId: string }> = [
    {
      input: { ...base, labels: { ...base.labels, interpreted: "Interp 界" } },
      slotId: "labels.interpreted",
    },
    {
      input: {
        ...base,
        people: { ...base.people, interpreter: "Interpreter 界" },
      },
      slotId: "people.interpreter",
    },
    {
      input: {
        ...base,
        turns: [
          base.turns[0],
          { ...base.turns[1], interpretedText: "Reply 界" },
        ],
      },
      slotId: "turns.1.interpreted.text",
    },
  ];
  cases.forEach(({ input, slotId }) => {
    _assertIsolatedThrow(input, slotId, source);
  });
  const classicSource = fixtures.classic();
  assert.equal(fixtures.report(preset, cases[0].input, classicSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, cases[0].input, classicSource, 150);
  });
});
