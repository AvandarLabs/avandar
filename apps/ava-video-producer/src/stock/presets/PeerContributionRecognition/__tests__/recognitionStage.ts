import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getPeopleFromMarkup,
  type PaintedPerson,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import {
  makeMarkedStage,
  type Shot,
} from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { PeerContributionRecognition } from "../PeerContributionRecognition";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../PeerContributionRecognition.fixtures";
import { inputSchema, type Input } from "../PeerContributionRecognition.schema";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset and finds its parts under every theme its tests use. */
export const recognitionStage = makeMarkedStage<Input>({
  presetId: "peer-contribution-recognition",
  Preset: PeerContributionRecognition,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  typeSteps: ["xs", "md", "xl", "2xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

const DENSE = _getFixture("dense");
const CHANGED = _getFixture("changed");

/** Inputs by which work is chosen, how it is praised, and whose tab shows. */
export const RECOGNITION_INPUTS = {
  /** One guide with its tab, and spoken words. */
  default: DEFAULT_INPUT,
  minimum: _getFixture("minimum"),
  /** The second of two, with the longest names, titles and words. */
  dense: DENSE,
  /** The first of two, past the second: a repair with its round corners. */
  denseFirst: {
    ...DENSE,
    focusedContributionId: DENSE.contributions[0].id,
  },
  denseFirstNoTab: {
    ...DENSE,
    focusedContributionId: DENSE.contributions[0].id,
    showAuthorshipTab: false,
  },
  /** The second of two, with a note and the maker's name under the work. */
  changed: CHANGED,
  changedFirst: {
    ...CHANGED,
    focusedContributionId: CHANGED.contributions[0].id,
  },
  oneRepair: {
    ...DEFAULT_INPUT,
    contributions: [{ id: "fix", label: "Fixed shelf", artifact: "repair" }],
    focusedContributionId: "fix",
  },
  oneDrawing: {
    ...DEFAULT_INPUT,
    contributions: [
      { id: "plan", label: "Assembly drawing", artifact: "drawing" },
    ],
    focusedContributionId: "plan",
  },
} satisfies Record<string, Input>;

/** The names of the inputs. */
export const RECOGNITION_NAMES = Object.keys(RECOGNITION_INPUTS) as Array<
  keyof typeof RECOGNITION_INPUTS
>;

/** A label on one frame: its color, how solid it is, where its letters are. */
export type SeenLabel = Box & { opacity: number; fill: string };

/** Every place where a text is painted, from the top down. */
export function getLabels({
  text,
  ...shot
}: Readonly<Shot<Input> & Readonly<{ text: string }>>): SeenLabel[] {
  return getDrawnStockPaintFromMarkup(recognitionStage.drawShot(shot))
    .texts.filter(({ label }) => {
      return label === text;
    })
    .map((drawn) => {
      const { left, top, right, bottom } = getLetterBoxFromDrawnText(drawn);
      const { opacity = 1, fill = "" } = drawn.lines[0];
      return { left, top, right, bottom, opacity, fill };
    })
    .sort((one, other) => {
      return one.top - other.top;
    });
}

/** The maker's name under their figure, which stands lowest of its copies. */
export function getMakerName(
  shot: Readonly<Shot<Input>>,
): SeenLabel | undefined {
  const { input = DEFAULT_INPUT } = shot;
  return getLabels({ ...shot, text: input.people.contributor }).at(-1);
}

/** The maker and the colleague as drawn, in this order. */
export function getMakerAndColleague(
  shot: Readonly<Shot<Input>>,
): PaintedPerson[] {
  return getPeopleFromMarkup(recognitionStage.drawShot(shot)).sort(
    (one, other) => {
      return one.place.x - other.place.x;
    },
  );
}
