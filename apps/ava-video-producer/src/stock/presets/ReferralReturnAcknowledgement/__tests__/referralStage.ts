import { prop } from "@avandar/utils";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { ReferralReturnAcknowledgement } from "../ReferralReturnAcknowledgement";
import {
  changedInput,
  DEFAULT_INPUT,
  fixtures,
} from "../ReferralReturnAcknowledgement.fixtures";
import {
  inputSchema,
  type Input,
} from "../ReferralReturnAcknowledgement.schema";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";

/** Draws the preset under every theme the referral tests use. */
export const referralStage = makePresetStage<Input>({
  presetId: "referral-return-acknowledgement",
  Preset: ReferralReturnAcknowledgement,
  inputSchema,
  themes: [
    makeClassicTheme({
      name: "zero-tempo-and-stagger",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
    makeClassicTheme({
      name: "zero-tempo",
      semantic: { motion: { tempo: 0 } },
    }),
  ],
});

/** One theme for each distinct value read from the themes, Classic first. */
function _getDistinctThemes(read: (theme: ResolvedVideoTheme) => unknown) {
  const { themeNames, getTheme } = referralStage;
  const values = themeNames.map((name) => {
    return JSON.stringify(read(getTheme(name)));
  });
  return themeNames.filter((_name, index) => {
    return values.indexOf(values[index]) === index;
  });
}

/** One theme for every way a theme can time the preset. */
export const TIMING_THEMES = _getDistinctThemes(({ semantic }) => {
  return semantic.motion;
});

/** One theme for every way a theme can paint a settled frame. */
export const PAINT_THEMES = _getDistinctThemes(({ semantic, atomic }) => {
  return { semantic: { ...semantic, motion: undefined }, atomic };
});

const FIVE_RETURNS: Input = {
  ...DEFAULT_INPUT,
  referrals: Array.from({ length: 5 }, (_, index) => {
    return {
      id: `r${index + 1}`,
      personLabel: `Person ${index + 1}`,
      attended: true,
      acknowledged: true,
    };
  }),
};

/** Shipped and derived inputs by the story each one tells. */
export const REFERRAL_INPUTS = {
  default: DEFAULT_INPUT,
  twoReturns: {
    ...DEFAULT_INPUT,
    referrals: DEFAULT_INPUT.referrals.map((referral) => {
      return { ...referral, acknowledged: referral.attended };
    }),
  },
  noReturn: changedInput,
  oneWaiting: {
    ...DEFAULT_INPUT,
    referrals: [DEFAULT_INPUT.referrals[2]],
  },
  fiveReturns: FIVE_RETURNS,
  fiveDense: fixtures[2].input,
  fiveWithoutLedger: { ...FIVE_RETURNS, showLedger: false },
  denseWithoutLedger: fixtures[4].input,
  personJourney: { ...DEFAULT_INPUT, emphasis: "person-journey" },
  withoutLedger: { ...DEFAULT_INPUT, showLedger: false },
} satisfies Record<string, Input>;

/** What one frame shows of a referral. */
export type LaneReading = {
  id: string;
  personX: number;
  state: string;
  /** The left edge of its acknowledgement, while there is one. */
  messageX: number | undefined;
};

/** The person, the state and the message of each referral in lane order. */
export function getLanesFromMarkup(markup: string): LaneReading[] {
  const messages = new Map(
    [...markup.matchAll(/<rect[^>]*data-return-id="([^"]*)"[^>]*>/g)].map(
      ([tag, id]) => {
        return [
          id,
          SvgAttributes.getNumberFromMarkup({ attributes: tag, name: "x" }),
        ];
      },
    ),
  );
  return [
    ...markup.matchAll(
      /data-person-id="([^"]*)" data-x="([^"]*)" data-state="([^"]*)"/g,
    ),
  ].map(([, id, x, state]) => {
    return { id, personX: Number(x), state, messageX: messages.get(id) };
  });
}

/** The ledger's quantities by category, or none without a ledger. */
export function getLedgerFromMarkup(markup: string): Record<string, string> {
  return Object.fromEntries(
    [
      ...markup.matchAll(
        /data-referral-category="([^"]*)" data-quantity="([^"]*)"/g,
      ),
    ].map(([, category, quantity]) => {
      return [category, quantity];
    }),
  );
}

/** The number of lanes in a state. */
export function getStateCount(
  lanes: readonly LaneReading[],
  state: string,
): number {
  return lanes.map(prop("state")).filter((candidate) => {
    return candidate === state;
  }).length;
}
