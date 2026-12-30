import { prop } from "@avandar/utils";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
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

/** The steps of the type scale that the labels stand for. */
export const TYPE_STEPS = ["3xs", "xs", "md", "xl"] as const;

/** Draws the preset under every theme the referral tests use. */
export const referralStage = makePresetStage<Input>({
  presetId: "referral-return-acknowledgement",
  Preset: ReferralReturnAcknowledgement,
  inputSchema,
  themes: [
    ...makeStockTextExtremes({ fontSizeSteps: TYPE_STEPS }),
    ...[12, 20].map((size) => {
      return {
        name: `every-step-at-${size}`,
        themeId: "classic",
        patches: [
          {
            fontSizes: Object.fromEntries(
              TYPE_STEPS.map((step) => {
                return [step, `${size}px`];
              }),
            ),
          },
        ],
      };
    }),
    // Letters as far apart as a theme may set them, and larger than usual.
    ...["classic", "avandar", "inter-studio"].flatMap((themeId) => {
      return [20, 40, 96].map((size) => {
        return {
          name: `widest-tracking-${themeId}-at-${size}`,
          themeId,
          patches: [
            {
              fontSizes: Object.fromEntries(
                TYPE_STEPS.map((step) => {
                  return [step, `${size}px`];
                }),
              ),
            },
            {
              other: {
                video: {
                  semantic: {
                    text: { graphic: { data: { letterSpacing: 0.4 } } },
                  },
                },
              },
            },
          ],
        };
      });
    }),
    {
      name: "widest-tracking-avandar",
      themeId: "avandar",
      patches: [
        {
          other: {
            video: {
              semantic: { text: { graphic: { data: { letterSpacing: 0.4 } } } },
            },
          },
        },
      ],
    },
    // Letters further apart than their own height, and as far as a font with
    // measured glyphs leaves a label its lines.
    ...[
      { themeId: "classic", letterSpacing: 1.5 },
      { themeId: "inter-studio", letterSpacing: 0.6 },
    ].map(({ themeId, letterSpacing }) => {
      return {
        name: `loosest-tracking-${themeId}`,
        themeId,
        patches: [
          {
            other: {
              video: {
                semantic: { text: { graphic: { data: { letterSpacing } } } },
              },
            },
          },
        ],
      };
    }),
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
