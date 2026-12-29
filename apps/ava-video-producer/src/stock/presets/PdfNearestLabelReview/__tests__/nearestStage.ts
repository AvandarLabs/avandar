import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  makeMarkedStage,
  type Shot,
} from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { PdfNearestLabelReview } from "../PdfNearestLabelReview";
import { DEFAULT_INPUT, fixtures } from "../PdfNearestLabelReview.fixtures";
import { inputSchema, type Input } from "../PdfNearestLabelReview.schema";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset and finds its parts under every theme its tests use. */
export const nearestStage = makeMarkedStage<Input>({
  presetId: "pdf-nearest-label-review",
  Preset: PdfNearestLabelReview,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  typeSteps: ["3xs", "xs", "md", "xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

const [WEST, EAST] = DEFAULT_INPUT.labels;

/** Inputs by how near the names are, and by whom a person chose. */
export const NEAREST_INPUTS = {
  /** Almost as near to one as to the other, and the nearer one is chosen. */
  default: DEFAULT_INPUT,
  /** Exactly as near, opposite corners, and nobody chose. */
  minimum: _getFixture("minimum"),
  /** Both names in one place at the corner, a hair from the figure. */
  dense: _getFixture("dense"),
  /** The farther one is chosen, and no numbers are shown. */
  changed: _getFixture("changed"),
  unresolved: _getFixture("unresolved"),
  /** Clearly nearer to one, while a person chose the other. */
  clearButFarther: {
    ...DEFAULT_INPUT,
    labels: [
      { ...WEST, x: 42, y: 46 },
      { ...EAST, x: 82, y: 72 },
    ],
    reviewedLabelId: "east",
  },
  /** Both names in one place, well away from the figure. */
  onePlace: {
    ...DEFAULT_INPUT,
    labels: [
      { ...WEST, x: 70, y: 30 },
      { ...EAST, x: 70, y: 30 },
    ],
  },
  /** The longest figure between names above and under it. */
  longFigure: {
    ...DEFAULT_INPUT,
    figure: { text: "123,456.7890", x: 50, y: 50 },
    labels: [
      { ...WEST, text: "Collection district", x: 50, y: 5 },
      { ...EAST, text: "Distribution center", x: 50, y: 95 },
    ],
  },
} satisfies Record<string, Input>;

/** The names of the inputs. */
export const NEAREST_NAMES = Object.keys(NEAREST_INPUTS) as Array<
  keyof typeof NEAREST_INPUTS
>;

/** The place of a position on the page. */
export function getPagePoint({ x, y }: Readonly<{ x: number; y: number }>): {
  x: number;
  y: number;
} {
  return { x: 100 + 3 * x, y: 170 + 3 * y };
}

/** A text on one frame: how solid it is, its size and where it is. */
export type SeenText = Box & {
  label: string;
  opacity: number;
  /** The size of its letters after all scaling. */
  size: number;
};

/** Every text of a frame. */
export function getTexts(shot: Readonly<Shot<Input>>): SeenText[] {
  return getDrawnStockPaintFromMarkup(nearestStage.drawShot(shot)).texts.map(
    (drawn) => {
      const { left, top, right, bottom } = getLetterBoxFromDrawnText(drawn);
      const { opacity = 1, baselineY = 0 } = drawn.lines[0] ?? {};
      const { label, fontSize } = drawn;
      // Exact data that a group enlarges still names its own size.
      const size = Math.max(fontSize, baselineY - drawn.top);
      return { left, top, right, bottom, opacity, label, size };
    },
  );
}

/** The strongest opacity a text is painted with, or 0 without it. */
export function getOpacity({
  text,
  ...shot
}: Readonly<Shot<Input> & Readonly<{ text: string }>>): number {
  return Math.max(
    0,
    ...getTexts(shot)
      .filter(({ label }) => {
        return label === text;
      })
      .map(({ opacity }) => {
        return opacity;
      }),
  );
}
