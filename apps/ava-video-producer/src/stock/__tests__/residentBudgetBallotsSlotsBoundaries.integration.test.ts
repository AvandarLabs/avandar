/** Resident Budget Ballots face, corner, symbol, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ResidentBudgetBallots/ResidentBudgetBallots.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { StockTextRectangle } from "../contracts/stockTextLayout/stockTextLayout.types";

const { patchDataText, patchTheme, report, slots } =
  ConsentReturnBallotShelfFixtures;
const PRESET = "resident-budget-ballots";

const CLEAN_TWO_PROJECT_INPUT = {
  ...fixtures[1].input,
  projects: [
    { id: "bench", label: "Bench", symbol: "bench" as const },
    { id: "books", label: "Books", symbol: "books" as const },
  ],
  ballots: [
    { id: "b1", projectId: "bench" },
    { id: "b2", projectId: null },
  ],
  showTotals: false,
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

function _patchClearanceTheme(): VideoThemeSource {
  return patchTheme({
    font: "inter",
    lineHeight: 5,
    patch: {
      lineHeights: { selected: "5" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { textStroke: 10 },
          },
          semantic: {
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
                  stroke: "$atomic.strokeWidth.textStroke",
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

function _patchExtremeOverflowTheme(): VideoThemeSource {
  return patchTheme({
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
              emphasis: "$atomic.strokeWidth.extreme",
              heavy: "$atomic.strokeWidth.extreme",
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

test("resident-budget-ballots separates faces on closing note line width", () => {
  const input = {
    ...CLEAN_TWO_PROJECT_INPUT,
    closingNote: "W".repeat(46),
  };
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
  assert.ok(
    inter.issues.some((issue) => {
      return issue.slotId === "closingNote" && issue.reason === "line-overflow";
    }),
  );
});

test("resident-budget-ballots tightens paper corners and rejects symbol stroke collisions", () => {
  const squarePaper = _getBounds(
    CLEAN_TWO_PROJECT_INPUT,
    patchTheme({
      font: "inter",
      patch: {
        other: {
          video: {
            atomic: { multiplier: { zero: 0 } },
            semantic: { corner: { scale: "$atomic.multiplier.zero" } },
          },
        },
      },
    }),
    "ballots.0.id",
  );
  const roundedPaper = _getBounds(
    CLEAN_TWO_PROJECT_INPUT,
    patchTheme({
      font: "inter",
      patch: {
        other: {
          video: {
            atomic: { multiplier: { triple: 3 } },
            semantic: { corner: { scale: "$atomic.multiplier.triple" } },
          },
        },
      },
    }),
    "ballots.0.id",
  );
  assert.ok(roundedPaper.x > squarePaper.x);
  const heavySymbol = report(
    PRESET,
    CLEAN_TWO_PROJECT_INPUT,
    patchTheme({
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
            },
          },
        },
      },
    }),
  );
  assert.equal(heavySymbol.ok, false);
  assert.ok(
    heavySymbol.issues.some((issue) => {
      return (
        issue.slotId === "projects.1.label" &&
        issue.reason === "height-overflow"
      );
    }),
  );
});

test("resident-budget-ballots enforces obstacle-free text-to-text clearance between tally and abstained", () => {
  const baseInput = {
    ...CLEAN_TWO_PROJECT_INPUT,
    ballots: [
      { id: "b1", projectId: null },
      { id: "b2", projectId: null },
    ],
    labels: {
      choices: "C",
      box: "B",
      tally: "WWWWWWWW WWWWWWWW WWWWWWWW",
      abstained: "",
      unit: "U",
      example: "E",
    },
    closingNote: "N",
  };
  const clearanceTheme = _patchClearanceTheme();
  const passingControl = report(PRESET, baseInput, clearanceTheme);
  const collidingPair = report(
    PRESET,
    {
      ...baseInput,
      labels: { ...baseInput.labels, abstained: "Abstained" },
    },
    clearanceTheme,
  );
  assert.equal(passingControl.ok, true);
  assert.equal(collidingPair.ok, false);
  assert.ok(
    collidingPair.issues.some((issue) => {
      return (
        issue.slotId === "labels.tally" && issue.reason === "height-overflow"
      );
    }),
  );
  assert.ok(
    collidingPair.issues.some((issue) => {
      return (
        issue.slotId === "labels.abstained" &&
        issue.reason === "height-overflow"
      );
    }),
  );
});

test("resident-budget-ballots clamps extreme post-clearance bounds without invalid-input", () => {
  const extremeSource = _patchExtremeOverflowTheme();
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
      checked.issues.filter((issue) => {
        return issue.reason === "invalid-input";
      }),
      [],
    );
  });
});
