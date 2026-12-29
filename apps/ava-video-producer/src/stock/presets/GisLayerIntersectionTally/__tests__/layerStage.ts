import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { makePresetStage } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { GisLayerIntersectionTally } from "../GisLayerIntersectionTally";
import {
  changedInput,
  DEFAULT_INPUT,
  denseInput,
  minimumInput,
} from "../GisLayerIntersectionTally.fixtures";
import { inputSchema, type Input } from "../GisLayerIntersectionTally.schema";
import { prop } from "@avandar/utils";

/** Draws the preset under every theme its tests use. */
export const layerStage = makeCardStage<Input>({
  presetId: "gis-layer-intersection-tally",
  Preset: GisLayerIntersectionTally,
  inputSchema,
  typeSteps: ["3xs", "xs", "md"],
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
export const TOTALS_THEME_NAMES = TOTALS_THEMES.map(prop("name"));

/** Draws the preset under the themes with large totals. */
export const totalsStage = makePresetStage<Input>({
  presetId: "gis-layer-intersection-tally",
  Preset: GisLayerIntersectionTally,
  inputSchema,
  themes: TOTALS_THEMES,
});

function _makeSquare({
  left,
  top,
  right,
  bottom,
}: Readonly<{
  left: number;
  top: number;
  right: number;
  bottom: number;
}>): Array<[number, number]> {
  return [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ];
}

const [first, second] = DEFAULT_INPUT.layers;
/** The longest words, in letters that every font has. */
const denseLatin: Input = JSON.parse(
  JSON.stringify(denseInput).replaceAll("界", "N"),
);

/** Inputs by the story each one tells. */
export const LAYER_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: minimumInput,
  dense: denseInput,
  denseLatin,
  changed: changedInput,
  /** Home A alone, 2 of 8 people. */
  difference: { ...DEFAULT_INPUT, operation: "first-minus-second" },
  /** Two areas that do not meet. */
  noneChosen: {
    ...DEFAULT_INPUT,
    layers: [
      {
        ...first,
        polygon: _makeSquare({ left: 10, top: 10, right: 45, bottom: 80 }),
      },
      {
        ...second,
        polygon: _makeSquare({ left: 55, top: 25, right: 90, bottom: 90 }),
      },
    ],
  },
  /** Twelve homes all over the map, with long names. */
  scattered: {
    ...denseLatin,
    households: denseLatin.households.map((household, index) => {
      return {
        ...household,
        x: 3.5 + (index % 4) * 31,
        y: 3.5 + Math.floor(index / 4) * 46,
      };
    }),
  },
} satisfies Record<string, Input>;

/**
 * A frame without the clips of its hatch, which have the shape of a layer. The
 * ink helpers read only rectangular ones. Without them the hatch takes up as
 * much room as the whole first layer, or more than it really does.
 */
export function getMarkupWithoutClips(markup: string): string {
  return markup.replace(/ clip-path="url\([^"]*\)"/g, "");
}
