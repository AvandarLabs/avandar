import assert from "node:assert/strict";
import test from "node:test";
import {
  getDistance,
  getUnion,
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { BACKFILL_INPUT_NAMES, BACKFILL_INPUTS } from "./backfillInputs";
import {
  backfillStage,
  getChips,
  getInkOf,
  getLateIds,
  getMiddle,
  type Chip,
  readWords,
} from "./backfillStage";
import type { Input } from "../SurveillanceReportingBackfill.schema";

const { draw } = backfillStage;

/**
 * The ways are the same in every theme. What differs is how many reports are
 * on them at once, and how densely the frames of a test look at them.
 */
const TRAVEL_THEMES = [
  "classic",
  "fast-tempo",
  "together-stagger",
  "slowest-everything",
];

type Shot = Readonly<{ input: Input; themeName: string }>;

/** Where the late chips rest: in the tray, and on their column. */
function _getRests({ input, themeName }: Shot): Chip[][] {
  return [0, 150].map((frame) => {
    return getChips({ markup: draw({ frame, input, themeName }), input });
  });
}

function _isAt({ chip, rest }: Readonly<{ chip: Box; rest: Box }>): boolean {
  return Math.hypot(chip.left - rest.left, chip.top - rest.top) < 1e-6;
}

/** Everything a report in the air must not touch. */
function _getObstacles({
  markup,
  chips,
  own,
}: Readonly<{ markup: string; chips: readonly Chip[]; own: Chip }>): Array<
  Box & { what: string }
> {
  const words = readWords(markup).filter((word) => {
    return !isInside(word, own);
  });
  const marks = [
    "data-bin-bar",
    "data-prior-outline",
    "data-chart-axis",
    "data-snapshot-card",
  ].flatMap((attribute) => {
    return getInkOf({ markup, attribute }).map((ink) => {
      return { ...ink, what: attribute };
    });
  });
  return [
    ...words.map((word) => {
      return { ...word, what: `"${word.label}"` };
    }),
    ...marks,
    ...chips
      .filter(({ id }) => {
        return id !== own.id;
      })
      .map((chip) => {
        return { ...chip, what: `chip ${chip.id}` };
      }),
  ];
}

BACKFILL_INPUT_NAMES.forEach((name) => {
  test(`a report in the air touches nothing on its way: ${name}`, () => {
    const input = BACKFILL_INPUTS[name];
    TRAVEL_THEMES.forEach((themeName) => {
      const [starts, ends] = _getRests({ input, themeName });
      getQuarterFrames({ from: 61, to: 108 }).forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const chips = getChips({ markup, input });
        chips.forEach((own, index) => {
          const isResting = [starts, ends].some((rests) => {
            return _isAt({ chip: own, rest: rests[index] });
          });
          if (isResting) {
            return;
          }
          _getObstacles({ markup, chips, own }).forEach((obstacle) => {
            const where = `${themeName} f${frame} chip ${own.id}`;
            assert.ok(
              !isOverlapping(own, obstacle),
              `${where} hits ${obstacle.what} ${JSON.stringify([own, obstacle])}`,
            );
          });
        });
      });
    });
  });
});
