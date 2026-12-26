import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  makeMarkedStage,
  type Shot,
} from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { ExpertiseRoleExchange } from "../ExpertiseRoleExchange";
import { DEFAULT_INPUT, fixtures } from "../ExpertiseRoleExchange.fixtures";
import { inputSchema, type Input } from "../ExpertiseRoleExchange.schema";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset and finds its parts under every theme its tests use. */
export const exchangeStage = makeMarkedStage<Input>({
  presetId: "expertise-role-exchange",
  Preset: ExpertiseRoleExchange,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  typeSteps: ["xs", "2xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

const [FIRST_TOPIC, SECOND_TOPIC] = DEFAULT_INPUT.topics;

/** Inputs by who shows first, where people sit, and what is named. */
export const EXCHANGE_INPUTS = {
  /** The person on the left shows first. */
  default: DEFAULT_INPUT,
  dense: _getFixture("dense"),
  /** The person on the right shows first, on opposite seats. */
  changed: _getFixture("changed"),
  denseOpposite: {
    ..._getFixture("dense"),
    tableArrangement: "opposite-sides",
  },
  jobsOff: {
    ...DEFAULT_INPUT,
    showJobRoles: false,
    tableArrangement: "opposite-sides",
  },
  /** The ruler is shown first and the guide second. */
  toolsSwapped: {
    ...DEFAULT_INPUT,
    topics: [
      { ...FIRST_TOPIC, demonstration: "align-ruler" },
      { ...SECOND_TOPIC, demonstration: "fold-guide" },
    ],
  },
} satisfies Record<string, Input>;

/** The names of the inputs. */
export const EXCHANGE_NAMES = Object.keys(EXCHANGE_INPUTS) as Array<
  keyof typeof EXCHANGE_INPUTS
>;

/** A label on one frame: how solid it is and where its letters are. */
export type SeenLabel = Box & { opacity: number };

/** Every place where a text is painted, from the top down. */
export function getLabels({
  text,
  ...shot
}: Readonly<Shot<Input> & Readonly<{ text: string }>>): SeenLabel[] {
  return getDrawnStockPaintFromMarkup(exchangeStage.drawShot(shot))
    .texts.filter(({ label }) => {
      return label === text;
    })
    .map((drawn) => {
      const { left, top, right, bottom } = getLetterBoxFromDrawnText(drawn);
      const { opacity = 1 } = drawn.lines[0];
      return { left, top, right, bottom, opacity };
    })
    .sort((one, other) => {
      return one.top - other.top;
    });
}

/** The people of an input in the order in which they show something. */
export function getExperts(input: Input): Array<Input["people"][number]> {
  return input.topics.map(({ expertId }) => {
    return input.people.find(({ id }) => {
      return id === expertId;
    })!;
  });
}
