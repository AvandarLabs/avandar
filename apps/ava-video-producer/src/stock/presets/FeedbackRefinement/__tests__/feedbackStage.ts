import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { makePresetStage } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { FeedbackRefinement } from "../FeedbackRefinement";
import { DEFAULT_INPUT, fixtures } from "../FeedbackRefinement.fixtures";
import { inputSchema, type Input } from "../FeedbackRefinement.schema";
import {
  getPaintThemesFromStage,
  getTimingThemesFromStage,
} from "./getDistinctThemes";
import { makeTrackingThemes } from "./makeTrackingThemes";

/** Draws the preset under every theme the feedback tests use. */
export const feedbackStage = makePresetStage<Input>({
  presetId: "feedback-refinement",
  Preset: FeedbackRefinement,
  inputSchema,
  themes: makeTrackingThemes(),
});

/** One theme for every way a theme can time the exchange. */
export const TIMING_THEMES = getTimingThemesFromStage(feedbackStage);
/** One theme for every way a theme can paint a settled exchange. */
export const PAINT_THEMES = getPaintThemesFromStage(feedbackStage);

const [, , dense, changed] = fixtures;
const TWO_ROUNDS: Input = {
  ...DEFAULT_INPUT,
  showRoundLabels: true,
  rounds: [
    {
      label: "Pass A",
      draft: "Share update",
      feedback: "Name the next step",
      revised: "Review the draft",
    },
    {
      label: "Pass B",
      draft: "Review the draft",
      feedback: "Name the next step",
      revised: "Review it by Friday",
    },
  ],
};

/** The longest copy a field takes, as one chain of revisions. */
function _makeLongInput(letter: string): Input {
  const [first, second, third] = ["A", "B", "C"].map((ending) => {
    return `${letter.repeat(25)}${ending}`;
  });
  return {
    ...dense.input,
    artifactLabel: letter.repeat(24),
    roleLabels: { author: letter.repeat(20), reviewer: letter.repeat(20) },
    finalLabel: letter.repeat(26),
    rounds: [
      { draft: first, revised: second },
      { draft: second, revised: third },
    ].map((copy) => {
      return {
        ...copy,
        label: letter.repeat(12),
        feedback: letter.repeat(28),
      };
    }),
  };
}

/** Shipped and derived exchanges by what each one is for. */
export const FEEDBACK_INPUTS = {
  default: DEFAULT_INPUT,
  changed: changed.input,
  dense: dense.input,
  twoRounds: TWO_ROUNDS,
  twoRoundsWithoutTrail: {
    ...TWO_ROUNDS,
    showReviewTrail: false,
    showRoundLabels: false,
  },
  wide: _makeLongInput("W"),
  symbols: _makeLongInput("@"),
  symbolsOnce: {
    ..._makeLongInput("@"),
    rounds: _makeLongInput("@").rounds.slice(0, 1),
  },
} satisfies Record<string, Input>;

/** The authored cues of an exchange. */
export type FeedbackCues = {
  trips: Array<{ start: number; review: number; commit: number }>;
  done: number;
  finalX: number;
};

/** The cues of an exchange with this input's number of rounds. */
export function getCuesFromInput({
  rounds,
}: Pick<Input, "rounds">): FeedbackCues {
  return rounds.length === 1
    ? { trips: [{ start: 32, review: 62, commit: 94 }], done: 132, finalX: 560 }
    : {
        trips: [
          { start: 32, review: 52, commit: 88 },
          { start: 88, review: 108, commit: 144 },
        ],
        done: 144,
        finalX: 100,
      };
}

/** The travelling card: where it is, and the copy it says it holds. */
export function getCardFromMarkup(markup: string): { x: number; text: string } {
  const [tag, text] =
    markup.match(/<(?:g|rect) data-draft="([^"]*)"[^>]*>/) ?? [];
  const x = tag?.match(/ (?:data-)?x="([^"]*)"/)?.[1];
  if (text === undefined || x === undefined) {
    throw new Error("No travelling card is drawn");
  }
  return { x: Number(x), text };
}

/** The place and opacity of a round's note, or undefined without one. */
export function getNoteFromMarkup({
  markup,
  round,
}: Readonly<{ markup: string; round: number }>):
  | { x: number; y: number; opacity: number }
  | undefined {
  const tag = markup.match(
    new RegExp(`<g data-feedback-note="${round}"[^>]*>`),
  )?.[0];
  if (!tag) {
    return undefined;
  }
  const [x, y, opacity] = ["data-x", "data-y", "opacity"].map((name) => {
    return SvgAttributes.getNumberFromMarkup({ attributes: tag, name });
  });
  return { x, y, opacity };
}

/** The opacity of the closing caption, or 0 without one. */
export function getCaptionOpacityFromMarkup(markup: string): number {
  const tag = markup.match(/<g data-final-caption="[^"]*"[^>]*>/)?.[0];
  return tag
    ? SvgAttributes.getNumberFromMarkup({ attributes: tag, name: "opacity" })
    : 0;
}
