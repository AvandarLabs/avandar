import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import {
  getPaintThemesFromStage,
  getTimingThemesFromStage,
} from "../../FeedbackRefinement/__tests__/getDistinctThemes";
import { makeTrackingThemes } from "../../FeedbackRefinement/__tests__/makeTrackingThemes";
import { makePresetStage } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { WorkDecomposition } from "../WorkDecomposition";
import { DEFAULT_INPUT, fixtures } from "../WorkDecomposition.fixtures";
import { inputSchema, type Input } from "../WorkDecomposition.schema";

/** Draws the preset under every theme the work tests use. */
export const workStage = makePresetStage<Input>({
  presetId: "work-decomposition",
  Preset: WorkDecomposition,
  inputSchema,
  themes: makeTrackingThemes(),
});

/** One theme for every way a theme can time the cuts. */
export const TIMING_THEMES = getTimingThemesFromStage(workStage);
/** One theme for every way a theme can paint the settled pieces. */
export const PAINT_THEMES = getPaintThemesFromStage(workStage);

const [, , dense, changed] = fixtures;

/** An input with one item for each effort, and short names unless given. */
function _makeInput({
  efforts,
  layout,
  labels = ["Plan", "Draft", "Review", "Test", "Package", "Ship"],
}: Readonly<{
  efforts: readonly number[];
  layout: Input["partitionLayout"];
  labels?: readonly string[];
}>): Input {
  return {
    ...DEFAULT_INPUT,
    partitionLayout: layout,
    workItems: efforts.map((effort, index) => {
      return { id: `item-${index}`, label: labels[index], effort };
    }),
  };
}

const SMALL_LAST = [5, 5, 5, 5, 5, 1];
const LONG_NAMES = [
  "Interview families",
  "Draft the findings",
  "Review with elders",
  "Test in two places",
  "Package for print",
  "Ship to all sites",
];

/** Shipped and derived partitions by what each one is for. */
export const WORK_INPUTS = {
  default: DEFAULT_INPUT,
  strips: changed.input,
  four: _makeInput({ efforts: [2, 4, 1, 3], layout: "alternating-cuts" }),
  five: _makeInput({ efforts: [2, 4, 1, 3, 5], layout: "strips" }),
  sixAlternating: _makeInput({
    efforts: [1, 5, 5, 5, 5, 5],
    layout: "alternating-cuts",
    labels: LONG_NAMES,
  }),
  flatPiece: _makeInput({
    efforts: [5, 1, 5, 5, 5, 5],
    layout: "alternating-cuts",
  }),
  lowPiece: _makeInput({
    efforts: [5, 1, 2, 2, 1],
    layout: "alternating-cuts",
  }),
  longWords: _makeInput({
    efforts: [5, 5, 5, 5, 5],
    layout: "strips",
    labels: [
      "Recommendations",
      "Plan",
      "Interviews",
      "Two more visits",
      "Communications",
    ],
  }),
  smallLast: _makeInput({ efforts: SMALL_LAST, layout: "strips" }),
  smallLastWithoutValues: {
    ..._makeInput({ efforts: SMALL_LAST, layout: "strips" }),
    showEffortValues: false,
  },
  dense: dense.input,
  denseStrips: { ...dense.input, partitionLayout: "strips" },
  symbols: {
    ..._makeInput({
      efforts: SMALL_LAST,
      layout: "strips",
      labels: SMALL_LAST.map(() => {
        return "@".repeat(18);
      }),
    }),
    parentLabel: "@".repeat(28),
    unitLabel: "@".repeat(16),
    groupingLabel: "@".repeat(26),
  },
} satisfies Record<string, Input>;

/** The frame each cut is complete, by the number of cuts. */
export const CUT_ENDS: Record<number, number[]> = {
  2: [55, 73],
  3: [52, 65, 79],
  4: [48, 59, 69, 79],
  5: [46, 54, 63, 71, 79],
};

/** How far each cut is drawn, from 0 to 1, in cut order. */
export function getCutProgressesFromMarkup(markup: string): number[] {
  return [...markup.matchAll(/data-cut-progress="([^"]*)"/g)].map(
    ([, progress]) => {
      return Number(progress);
    },
  );
}

/** A tinted piece of the slab. */
export type DrawnPiece = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** The pieces that have their tint, in item order. */
export function getPiecesFromMarkup(markup: string): DrawnPiece[] {
  const drawn = [...markup.matchAll(/<g data-piece="([^"]*)"[^>]*>/g)];
  const plain = [...markup.matchAll(/<rect data-piece-id="([^"]*)"[^>]*>/g)];
  return (drawn.length > 0 ? drawn : plain).map(([tag, id]) => {
    const [x, y, width, height] = ["x", "y", "width", "height"].map((name) => {
      return SvgAttributes.getNumberFromMarkup({
        attributes: tag.replaceAll(" data-", " "),
        name,
      });
    });
    return { id, x, y, width, height };
  });
}
