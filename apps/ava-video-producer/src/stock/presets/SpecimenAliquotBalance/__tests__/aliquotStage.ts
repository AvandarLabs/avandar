import assert from "node:assert/strict";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { SpecimenAliquotBalance } from "../SpecimenAliquotBalance";
import {
  changedInput,
  DEFAULT_INPUT,
  fixtures,
} from "../SpecimenAliquotBalance.fixtures";
import { inputSchema, type Input } from "../SpecimenAliquotBalance.schema";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset under every theme the aliquot tests use. */
export const aliquotStage = makePresetStage<Input>({
  presetId: "specimen-aliquot-balance",
  Preset: SpecimenAliquotBalance,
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
  const { themeNames, getTheme } = aliquotStage;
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

/** Identifiers every studio font can draw. */
function _withPlainIds(input: Input): Input {
  return {
    ...input,
    parent: { ...input.parent, id: "EX-P" },
    aliquots: input.aliquots.map((aliquot, index) => {
      return { ...aliquot, id: `EX-P-${index}` };
    }),
  };
}

/** Shipped and derived inputs by the story each one tells. */
export const ALIQUOT_INPUTS: Record<string, Input> = {
  default: DEFAULT_INPUT,
  noRemainder: {
    ...DEFAULT_INPUT,
    aliquots: [
      { ...DEFAULT_INPUT.aliquots[0], volume: 2 },
      { ...DEFAULT_INPUT.aliquots[1], volume: 4 },
    ],
  },
  oneChild: _withPlainIds(changedInput),
  threeChildren: {
    ...DEFAULT_INPUT,
    parent: { ...DEFAULT_INPUT.parent, volume: 7 },
    aliquots: [2, 1, 3].map((volume, index) => {
      return { id: `EX-P-${index}`, label: `Aliquot ${index}`, volume };
    }),
  },
  fourChildren: _withPlainIds(fixtures[2].input),
  toggled: _withPlainIds(fixtures[4].input),
  lineageOnly: { ...DEFAULT_INPUT, showEquation: false },
  equationOnly: { ...DEFAULT_INPUT, showLineage: false },
};

/** The first and last frame of each child's window, by number of children. */
export const WINDOWS: Record<number, Array<readonly [number, number]>> = {
  1: [[34, 58]],
  2: [
    [34, 58],
    [59, 84],
  ],
  4: [
    [34, 50],
    [51, 67],
    [68, 84],
    [85, 101],
  ],
};

/** The fill of each tube, the parent first, in material units. */
export function getFillsFromMarkup(markup: string): number[] {
  return [...markup.matchAll(/<rect data-liquid-id=[^>]*>/g)].map(([tag]) => {
    return (
      SvgAttributes.getNumberFromMarkup({ attributes: tag, name: "height" }) / 9
    );
  });
}

/** The figure painted in a group marked with a data attribute. */
export function getFigureFromMarkup(markup: string, mark: string): string {
  const figure = markup.match(
    new RegExp(`<g ${mark}[^>]*><(?:text|g)[^>]*aria-label="([^"]*)"`),
  );
  assert.ok(figure, `No figure for ${mark}`);
  return figure[1];
}

/** Every painted text with the box its letters stay in. */
export function getLettersFromMarkup(
  markup: string,
): Array<{ text: string; box: Box }> {
  return getDrawnStockPaintFromMarkup(markup).texts.map((text) => {
    return {
      text: text.text ?? text.label,
      box: getLetterBoxFromDrawnText(text),
    };
  });
}
