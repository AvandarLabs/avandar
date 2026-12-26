import { propEq } from "@avandar/utils";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { makePresetStage } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { CatchmentUnionGaps } from "../CatchmentUnionGaps";
import {
  changedInput,
  defaultInput,
  fixtures,
} from "../CatchmentUnionGaps.fixtures";
import { inputSchema, type Input } from "../CatchmentUnionGaps.schema";

/** Draws the preset under every theme its tests use. */
export const catchmentStage = makeCardStage<Input>({
  presetId: "catchment-union-gaps",
  Preset: CatchmentUnionGaps,
  inputSchema,
  typeSteps: ["3xs", "xl"],
});

/**
 * Themes with the totals' own step at its largest in every letter spacing,
 * alone and together with the steps of the words around them.
 */
const TOTALS_THEMES = [["6xl"], ["3xs", "xs", "6xl"]].flatMap((steps) => {
  return [0, 0.125, 0.4].map((letterSpacing) => {
    return {
      name: `${steps.join("-")}-spaced-${letterSpacing}`,
      themeId: "classic",
      patches: [
        {
          fontSizes: Object.fromEntries(
            steps.map((step) => {
              return [step, "96px"];
            }),
          ),
          other: {
            video: {
              semantic: { text: { graphic: { data: { letterSpacing } } } },
            },
          },
        },
      ],
    };
  });
});

/** The names of the themes with large totals. */
export const TOTALS_THEME_NAMES = TOTALS_THEMES.map(({ name }) => {
  return name;
});

/** Draws the preset under the themes with large totals. */
export const totalsStage = makePresetStage<Input>({
  presetId: "catchment-union-gaps",
  Preset: CatchmentUnionGaps,
  inputSchema,
  themes: TOTALS_THEMES,
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

/** The dense one in letters that fit in the widest spacing of any theme. */
const dense: Input = JSON.parse(
  JSON.stringify(_getFixture("dense")).replaceAll("M", "N"),
);

/** Inputs by the story each one tells. */
export const CATCHMENT_INPUTS = {
  default: defaultInput,
  minimum: _getFixture("minimum"),
  dense,
  changed: changedInput,
  /** The same map counted in people. */
  members: { ...defaultInput, measure: "members" },
  /** Every home is outside. */
  nothingCovered: {
    ...defaultInput,
    gapEmphasis: "hatch",
    households: defaultInput.households.map((household, index) => {
      return { ...household, x: 92 + (index % 2) * 4, y: 20 + index * 20 };
    }),
  },
  /** Twelve homes all over the map. */
  scattered: {
    ...dense,
    gapEmphasis: "hatch",
    households: dense.households.map((household, index) => {
      return {
        ...household,
        x: 2.5 + (index % 4) * 31.5,
        y: 2.5 + Math.floor(index / 4) * 47.5,
      };
    }),
  },
} satisfies Record<string, Input>;

/**
 * A frame without the mask of its common fill. Without it the fill takes up
 * the whole map, or more than it really does.
 */
export function getMarkupWithoutMask(markup: string): string {
  return markup.replace(/ mask="url\([^"]*\)"/g, "");
}
