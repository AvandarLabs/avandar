/** Resident Budget Ballots motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeSchemas } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ResidentBudgetBallots/ResidentBudgetBallots.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const { classic, patchTheme, report } = ConsentReturnBallotShelfFixtures;
const PRESET = "resident-budget-ballots";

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
  showTotals: true,
};

const BALLOT_HAND_INPUT = {
  ...CLEAN_BALLOT_INPUT,
  projects: [
    { id: "bench", label: "", symbol: "bench" as const },
    { id: "books", label: "", symbol: "books" as const },
  ],
  ballots: [
    { id: "b1", projectId: null },
    { id: "b2", projectId: "bench" },
  ],
  labels: {
    choices: "WWWWWWWWWWWWWWWWWWW WWW",
    box: "",
    tally: "",
    abstained: "",
    unit: "",
    example: "",
  },
  showTotals: false,
  closingNote: " ",
};

function _hasIssue(
  checked: Readonly<TextFitReport>,
  slotId: string,
  reason?: string,
  field?: string,
): boolean {
  return checked.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      (reason === undefined || issue.reason === reason) &&
      (field === undefined || issue.field === field)
    );
  });
}

function _patchOvershoot(
  kind: "travel" | "exit",
  curve: readonly [number, number, number, number],
): VideoThemeSource {
  return patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [...curve] } },
          semantic: {
            motion: {
              easingProfile: "authored",
              [kind]: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("resident-budget-ballots guards positive and negative travel overshoot differentially", () => {
  const positiveTravel = report(
    PRESET,
    CLEAN_BALLOT_INPUT,
    _patchOvershoot("travel", [0.3, 2, 0.6, 2]),
  );
  const negativeTravel = report(
    PRESET,
    CLEAN_BALLOT_INPUT,
    _patchOvershoot("travel", [0.3, -1, 0.6, -1]),
  );
  [positiveTravel, negativeTravel].forEach((checked) => {
    assert.equal(checked.ok, false);
    assert.ok(_hasIssue(checked, "ballots.0.id", "unsupported-geometry"));
    assert.equal(_hasIssue(checked, "closingNote"), false);
  });
});

test("resident-budget-ballots guards positive and negative exit overshoot differentially", () => {
  const positiveExit = report(
    PRESET,
    CLEAN_BALLOT_INPUT,
    _patchOvershoot("exit", [0.3, 2, 0.6, 2]),
  );
  const negativeExit = report(
    PRESET,
    CLEAN_BALLOT_INPUT,
    _patchOvershoot("exit", [0.3, -1, 0.6, -1]),
  );
  assert.ok(_hasIssue(positiveExit, "labels.example"));
  assert.equal(_hasIssue(positiveExit, "closingNote"), false);
  assert.ok(_hasIssue(negativeExit, "closingNote"));
  assert.equal(_hasIssue(negativeExit, "labels.example"), false);
});

test("resident-budget-ballots spares whitespace slots under rough sketch and overshoot", () => {
  const source = patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, -1, 0.6, -1] } },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
            motion: {
              easingProfile: "authored",
              travel: { easing: "$atomic.easing.overshoot" },
              exit: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
  const blankInput = {
    ...CLEAN_BALLOT_INPUT,
    labels: { ...CLEAN_BALLOT_INPUT.labels, unit: "   ", abstained: "   " },
    closingNote: "   ",
  };
  const blankIds = new Set(["labels.unit", "labels.abstained", "closingNote"]);
  const checked = report(PRESET, blankInput, source);
  assert.deepEqual(
    checked.issues.filter((issue) => {
      return blankIds.has(issue.slotId);
    }),
    [],
  );
});

test("resident-budget-ballots remains valid across slow and fast tempo extremes", () => {
  [0.8, 1.5].forEach((tempo) => {
    const source = patchTheme({
      patch: {
        other: {
          video: {
            atomic: { tempo: { selected: tempo } },
            semantic: { motion: { tempo: "$atomic.tempo.selected" } },
          },
        },
      },
    });
    assert.equal(report(PRESET, CLEAN_BALLOT_INPUT, source).ok, true);
  });
});

test("resident-budget-ballots attributes rough box differentially", () => {
  const roughBox = report(
    PRESET,
    CLEAN_BALLOT_INPUT,
    patchTheme({
      patch: {
        other: {
          video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
        },
      },
    }),
  );
  assert.equal(roughBox.ok, false);
  assert.ok(_hasIssue(roughBox, "ballots.0.id", "unsupported-geometry"));
  assert.equal(_hasIssue(roughBox, "labels.example"), false);
  assert.equal(_hasIssue(roughBox, "closingNote"), false);
});

test("resident-budget-ballots attributes rough shape differentially", () => {
  const roughShape = report(
    PRESET,
    CLEAN_BALLOT_INPUT,
    patchTheme({
      patch: {
        other: {
          video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
        },
      },
    }),
  );
  assert.equal(roughShape.ok, false);
  assert.ok(_hasIssue(roughShape, "labels.abstained", "unsupported-geometry"));
  assert.equal(_hasIssue(roughShape, "labels.example"), false);
  assert.equal(_hasIssue(roughShape, "closingNote"), false);
});

test("resident-budget-ballots admits extreme Classic theme overrides without rejection", () => {
  const extremeClassic = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "ballots-extreme-classic",
    label: "Ballots Extreme Classic",
    extends: "classic",
    other: {
      video: {
        atomic: { multiplier: { triple: 3 } },
        semantic: {
          sketch: {
            box: "$sketch.profile.rough",
            shape: "$sketch.profile.rough",
          },
          stroke: { scale: "$atomic.multiplier.triple" },
          corner: { scale: "$atomic.multiplier.triple" },
        },
      },
    },
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: {
      themeId: extremeClassic.id,
      patches: [],
      documents: [extremeClassic],
    },
    overrideIds: [],
  });
  assert.equal(makeResolvedVideoThemeFromSource(classic()).id, "classic");
  assert.equal(report(PRESET, DEFAULT_INPUT, source).ok, true);
});

test("resident-budget-ballots attributes rough ballot hand shape onto choices label", () => {
  const roughHandSource = patchTheme({
    font: "figtreeStudio",
    lineHeight: 3.74,
    patch: {
      lineHeights: { selected: "3.74" },
      other: {
        video: {
          atomic: { strokeWidth: { heavy: 12 }, multiplier: { triple: 3 } },
          semantic: {
            sketch: { shape: "$sketch.profile.rough" },
            stroke: {
              emphasis: "$atomic.strokeWidth.heavy",
              scale: "$atomic.multiplier.triple",
            },
          },
        },
      },
    },
  });
  const checked = report(PRESET, BALLOT_HAND_INPUT, roughHandSource);
  assert.equal(checked.ok, false);
  assert.ok(
    _hasIssue(
      checked,
      "labels.choices",
      "unsupported-geometry",
      "sketch.shape",
    ),
  );
});
