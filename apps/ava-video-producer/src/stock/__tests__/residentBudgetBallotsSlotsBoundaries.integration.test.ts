/** Resident Budget Ballots face, corner, symbol, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ResidentBudgetBallots/ResidentBudgetBallots.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";

const { patchDataText, patchTheme, report, slots } =
  ConsentReturnBallotShelfFixtures;
const PRESET = "resident-budget-ballots";

const BLANK_LABELS = {
  choices: "",
  box: "",
  tally: "",
  abstained: "",
  unit: "",
  example: "",
};

const CLEAN_BALLOT_INPUT = {
  ...fixtures[1].input,
  tallyArrangement: "rows" as const,
  projects: [
    { id: "bench", label: "Bench", symbol: "bench" as const },
    { id: "books", label: "Books", symbol: "books" as const },
    { id: "garden", label: "", symbol: "garden" as const },
  ],
  ballots: [
    { id: "b1", projectId: "bench" },
    { id: "b2", projectId: "bench" },
  ],
  showTotals: false,
};

const WHITESPACE_UNIT_INPUT = {
  ...fixtures[1].input,
  tallyArrangement: "stacks" as const,
  showTotals: false,
  projects: [
    {
      id: "p0",
      label: "WWWWWWWWWW WWWWWWWWWW WWWW",
      symbol: "bench" as const,
    },
    { id: "p1", label: "", symbol: "books" as const },
  ],
  ballots: [
    { id: "b0", projectId: null },
    { id: "b1", projectId: null },
  ],
  labels: {
    ...BLANK_LABELS,
    choices: "C",
    box: "B",
    tally: "T",
    unit: " ",
    example: "E",
  },
  closingNote: " ",
};

function _getBounds(
  input: unknown,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = slots(PRESET, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _hasIssue(
  checked: Readonly<TextFitReport>,
  slotId: string,
  reason: string,
): boolean {
  return checked.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _createBallotDataStyle(
  textStroke: number | undefined,
  extreme: boolean,
): Record<string, string> {
  return {
    family: "$atomic.fontFamily.selected",
    size: "$fontSizes.3xs",
    weight:
      extreme || textStroke !== undefined
        ? "$atomic.fontWeight.bold"
        : "$atomic.fontWeight.regular",
    lineHeight: "$lineHeights.selected",
    ...(extreme ? { letterSpacing: "$atomic.letterSpacing.selected" } : {}),
    ...(textStroke !== undefined
      ? { stroke: "$atomic.strokeWidth.textStroke" }
      : {}),
    color: "$color.text",
  };
}

function _patchBallotStrokeTheme(
  font: "inter" | "figtreeStudio",
  lineHeight: number,
  scale: number,
  options?: Readonly<{ textStroke?: number; extreme?: boolean }>,
): VideoThemeSource {
  const textStroke = options?.textStroke;
  const extreme = options?.extreme === true;
  const extraStroke = extreme
    ? {
        default: "$atomic.strokeWidth.heavy",
        heavy: "$atomic.strokeWidth.heavy",
      }
    : {};
  return patchTheme({
    font,
    lineHeight,
    patch: {
      lineHeights: { selected: String(lineHeight) },
      other: {
        video: {
          atomic: {
            ...(extreme ? { letterSpacing: { selected: 0.4 } } : {}),
            strokeWidth: { heavy: 12, textStroke: textStroke ?? 0 },
            multiplier: { selected: scale },
          },
          semantic: {
            stroke: {
              ...extraStroke,
              emphasis: "$atomic.strokeWidth.heavy",
              scale: "$atomic.multiplier.selected",
            },
            ...(extreme
              ? { corner: { scale: "$atomic.multiplier.selected" } }
              : {}),
            text: {
              graphic: { data: _createBallotDataStyle(textStroke, extreme) },
            },
          },
        },
      },
    },
  });
}

test("resident-budget-ballots separates faces on closing note line width", () => {
  const input = { ...CLEAN_BALLOT_INPUT, closingNote: "W".repeat(46) };
  const figtree = report(
    PRESET,
    input,
    patchDataText({ font: "figtreeStudio", weight: 400, letterSpacing: 0.2 }),
  );
  const inter = report(
    PRESET,
    input,
    patchDataText({ font: "inter", weight: 400, letterSpacing: 0.2 }),
  );
  assert.equal(figtree.ok, true);
  assert.equal(inter.ok, false);
  assert.ok(_hasIssue(inter, "closingNote", "line-overflow"));
});

test("resident-budget-ballots tightens paper corners under corner scale", () => {
  const [squarePaper, roundedPaper] = [0, 3].map((scale) => {
    return _getBounds(
      CLEAN_BALLOT_INPUT,
      patchTheme({
        font: "inter",
        patch: {
          other: {
            video: {
              atomic: { multiplier: { selected: scale } },
              semantic: { corner: { scale: "$atomic.multiplier.selected" } },
            },
          },
        },
      }),
      "ballots.0.id",
    );
  });
  assert.ok(roundedPaper.x > squarePaper.x);
});

test("resident-budget-ballots rejects symbol stroke collisions", () => {
  const heavyBooks = report(
    PRESET,
    CLEAN_BALLOT_INPUT,
    _patchBallotStrokeTheme("inter", 1.5, 3),
  );
  assert.equal(heavyBooks.ok, false);
  assert.ok(_hasIssue(heavyBooks, "projects.1.label", "height-overflow"));
  const benchInput = {
    ...CLEAN_BALLOT_INPUT,
    projects: [
      { id: "bench", label: "Bench", symbol: "bench" as const },
      { id: "books", label: "", symbol: "books" as const },
    ],
    labels: BLANK_LABELS,
    closingNote: " ",
  };
  const heavyBench = report(
    PRESET,
    benchInput,
    _patchBallotStrokeTheme("inter", 1.5, 3, { textStroke: 4 }),
  );
  assert.equal(heavyBench.ok, false);
  assert.ok(_hasIssue(heavyBench, "projects.0.label", "height-overflow"));
});

test("resident-budget-ballots rejects heavy-emphasis ballot hand colliding with choices label", () => {
  const handInput = {
    ...CLEAN_BALLOT_INPUT,
    projects: [
      { id: "bench", label: "", symbol: "bench" as const },
      { id: "books", label: "", symbol: "books" as const },
    ],
    ballots: [
      { id: "b1", projectId: null },
      { id: "b2", projectId: "bench" },
    ],
    labels: { ...BLANK_LABELS, choices: "WWWWWWWWWWWWWWWWWWW WWW" },
    closingNote: " ",
  };
  const unitScale = report(
    PRESET,
    handInput,
    _patchBallotStrokeTheme("figtreeStudio", 3.74, 1),
  );
  const tripleScale = report(
    PRESET,
    handInput,
    _patchBallotStrokeTheme("figtreeStudio", 3.74, 3),
  );
  assert.equal(unitScale.ok, true);
  assert.equal(tripleScale.ok, false);
  assert.ok(_hasIssue(tripleScale, "labels.choices", "height-overflow"));
});

test("resident-budget-ballots enforces symmetric two-sided clearance across whitespace unit", () => {
  const clearanceTheme = patchDataText({
    font: "inter",
    lineHeight: 3.8,
    weight: 700,
    letterSpacing: 0.35,
  });
  const passingControl = report(PRESET, WHITESPACE_UNIT_INPUT, clearanceTheme);
  const collidingPair = report(
    PRESET,
    { ...WHITESPACE_UNIT_INPUT, closingNote: "Peer" },
    clearanceTheme,
  );
  assert.equal(passingControl.ok, true);
  assert.equal(collidingPair.ok, false);
  assert.ok(_hasIssue(collidingPair, "projects.0.label", "height-overflow"));
  assert.ok(_hasIssue(collidingPair, "closingNote", "height-overflow"));
});

test("resident-budget-ballots clamps extreme post-clearance bounds without invalid-input", () => {
  const extremeSource = _patchBallotStrokeTheme("inter", 5, 3, {
    textStroke: 12,
    extreme: true,
  });
  [DEFAULT_INPUT, fixtures[1].input, fixtures[2].input].forEach((input) => {
    const declared = slots(PRESET, input, extremeSource);
    assert.ok(
      declared.every((slot) => {
        return (
          slot.availableBounds === undefined ||
          (slot.availableBounds.width >= 0.01 &&
            slot.availableBounds.height >= 0.01)
        );
      }),
    );
    const checked = report(PRESET, input, extremeSource);
    assert.equal(checked.ok, false);
    assert.deepEqual(
      checked.issues.filter(propEq("reason", "invalid-input")),
      [],
    );
  });
});
