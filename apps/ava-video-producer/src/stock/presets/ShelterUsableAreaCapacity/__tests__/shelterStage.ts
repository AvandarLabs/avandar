import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { ShelterUsableAreaCapacity } from "../ShelterUsableAreaCapacity";
import {
  changedInput,
  DEFAULT_INPUT,
  denseInput,
  fixtures,
  minimumInput,
} from "../ShelterUsableAreaCapacity.fixtures";
import { inputSchema, type Input } from "../ShelterUsableAreaCapacity.schema";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";

const PARTS = {
  presetId: "shelter-usable-area-capacity",
  Preset: ShelterUsableAreaCapacity,
  inputSchema,
} as const;

const cardStage = makeCardStage<Input>({
  ...PARTS,
  typeSteps: ["xs", "md"],
});
/** The table's figures at the largest sizes, and sleeping tiles at their
 * faintest and fullest. */
const OWN_EXTREMES = [
  ...makeStockTextExtremes({ fontSizeSteps: ["6xl"] }),
  ...[0, 1].map((dimmed) => {
    return makeClassicTheme({
      name: `dimmed-${dimmed}`,
      semantic: { alpha: { dimmed }, color: { textMuted: "#ffffff" } },
    });
  }),
];
const ownStage = makePresetStage<Input>({ ...PARTS, themes: OWN_EXTREMES });
const OWN_THEMES = OWN_EXTREMES.map(({ name }) => {
  return name;
});

/** Draws the preset under every theme its tests use. */
export const shelterStage = {
  ...cardStage,
  /** One theme for every way a theme can paint a settled frame. */
  paintThemes: [...cardStage.paintThemes, ...OWN_THEMES],
  /** The resolved theme of a name. */
  getTheme: (themeName: string): ResolvedVideoTheme => {
    return (OWN_THEMES.includes(themeName) ? ownStage : cardStage).getTheme(
      themeName,
    );
  },
  /** The markup of one frame. Classic and the default input if not named. */
  draw: ({
    input = DEFAULT_INPUT,
    ...shot
  }: Readonly<{
    frame: number;
    input?: Input;
    themeName?: string;
  }>): string => {
    return (
      OWN_THEMES.includes(shot.themeName ?? "classic") ? ownStage : cardStage
    ).draw({ ...shot, input });
  },
};

/** The themes that come with the producer. */
export const BUILT_IN_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
];

type Role = Input["floorTiles"][number]["role"];

/** A full floor of four by three tiles in the given roles, row by row. */
function _makeFloor(getRole: (index: number) => Role): Input["floorTiles"] {
  return Array.from({ length: 12 }, (_, index) => {
    return {
      id: `t${index}`,
      column: index % 4,
      row: Math.floor(index / 4),
      role: getRole(index),
    };
  });
}

const SLEEPING_FLOOR = _makeFloor(() => {
  return "sleeping";
});
const WIDE_WORDS = "WWWWW WWWWWW WWWWWW WWWWWWW WWWWW WWWWWW WWW";

function _makeCopy(text: string): Input["copy"] {
  return Object.fromEntries(
    Object.keys(DEFAULT_INPUT["copy"]).map((field) => {
      return [field, text];
    }),
  ) as Input["copy"];
}

/** Inputs by what each one shows. */
export const SHELTER_INPUTS = {
  /** 12 of 24, 2 for each place: 6 places, 8 people. */
  default: DEFAULT_INPUT,
  /** Four closed tiles and nobody registered. */
  minimum: minimumInput,
  /** Twelve tiles in all roles, 160 places, the widest words. */
  dense: denseInput,
  /** 24.09 divided by 0.73: 33 places without a rest, no outline. */
  changed: changedInput,
  unicode: fixtures[4].input,
  /** Every sleeping tile closed, 8 people. */
  zeroUsable: {
    ...DEFAULT_INPUT,
    floorTiles: DEFAULT_INPUT["floorTiles"].map((tile) => {
      return tile.role === "sleeping"
        ? { ...tile, role: "closed" as const }
        : tile;
    }),
  },
  /** The most places there can be: 480. */
  maxPlaces: {
    ...DEFAULT_INPUT,
    floorTiles: SLEEPING_FLOOR,
    areaPerTile: 20,
    illustrativeAreaPerPlace: 0.5,
    registeredPeople: 40,
  },
  /** 12 divided by 5: two places and a rest of 2, one person. */
  withRest: {
    ...DEFAULT_INPUT,
    illustrativeAreaPerPlace: 5,
    registeredPeople: 1,
  },
  /** One tile that is smaller than a place: everything is the rest. */
  onlyRest: {
    ...DEFAULT_INPUT,
    floorTiles: _makeFloor((index) => {
      return index === 5 ? "sleeping" : "storage";
    }),
    areaPerTile: 1.25,
    illustrativeAreaPerPlace: 20,
  },
  /** 40 places in the narrowest ruler, with a rest of a hundredth. */
  narrowRuler: {
    ...DEFAULT_INPUT,
    floorTiles: _makeFloor((index) => {
      return index === 11 ? "sleeping" : "closed";
    }),
    areaPerTile: 20,
    illustrativeAreaPerPlace: 0.51,
  },
  /** The longest figures, and a rest that is wider than its ruler has room. */
  longFigures: {
    ...DEFAULT_INPUT,
    floorTiles: SLEEPING_FLOOR,
    areaPerTile: 19.99,
    illustrativeAreaPerPlace: 19.98,
  },
  /** A floor with a step, and sleeping tiles in every row and column. */
  stepped: {
    ...DEFAULT_INPUT,
    floorTiles: [
      { id: "n", column: 3, row: 0, role: "sleeping" },
      { id: "e", column: 3, row: 1, role: "storage" },
      { id: "s", column: 2, row: 1, role: "sleeping" },
      { id: "w", column: 1, row: 1, role: "circulation" },
      { id: "x", column: 1, row: 2, role: "sleeping" },
      { id: "", column: 0, row: 2, role: "sleeping" },
    ],
  },
  /** The widest capitals in every label, and the longest figures. */
  widest: {
    ...denseInput,
    areaPerTile: 19.99,
    illustrativeAreaPerPlace: 19.98,
    copy: _makeCopy(WIDE_WORDS),
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const SHELTER_INPUT_NAMES = Object.keys(SHELTER_INPUTS) as ReadonlyArray<
  keyof typeof SHELTER_INPUTS
>;

/** One painted text, the box around its letters, and how strong it is. */
export type Word = Box & { label: string; opacity: number; fontSize: number };

/** The product of the opacities around each text, in drawing order. */
function _getTextOpacities(markup: string): number[] {
  const tags = [...markup.matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>/g)];
  return tags.reduce<{ stack: number[]; found: number[] }>(
    ({ stack, found }, [, closing, name, attributes, selfClosing]) => {
      if (closing) {
        return { stack: stack.slice(0, -1), found };
      }
      const own = Number(/\sopacity="([^"]*)"/.exec(attributes)?.[1] ?? 1);
      const fill = Number(
        /\sfill-opacity="([^"]*)"/.exec(attributes)?.[1] ?? 1,
      );
      const opacity = stack[stack.length - 1] * own;
      return {
        stack: selfClosing ? stack : [...stack, opacity],
        found: name === "text" ? [...found, opacity * fill] : found,
      };
    },
    { stack: [1], found: [] },
  ).found;
}

/** Every text of a frame, in drawing order. */
export function getTexts(markup: string): Word[] {
  const opacities = _getTextOpacities(markup).filter((opacity) => {
    return opacity > 0;
  });
  const { texts } = getDrawnStockPaintFromMarkup(markup);
  if (opacities.length !== texts.length) {
    throw new Error(`${texts.length} texts, ${opacities.length} opacities`);
  }
  return texts.map((text, index) => {
    return {
      ...getLetterBoxFromDrawnText(text),
      label: text.label,
      fontSize: text.fontSize,
      opacity: opacities[index],
    };
  });
}

/** Everything painted under one `data-*` attribute. */
export function getInkOf({
  markup,
  attribute,
}: Readonly<{ markup: string; attribute: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return data[attribute] !== undefined;
  });
}

/** The place of each floor tile, by its ID. */
export function getTiles(markup: string): Map<string, Box> {
  return getBoxesFromMarkup({ attribute: "data-floor-tile", markup });
}

/** The boxes painted under an attribute, one for each of its values. */
export function getBoxesFromMarkup({
  attribute,
  markup,
}: Readonly<{ attribute: string; markup: string }>): Map<string, Box> {
  const values = getInkOf({ markup, attribute }).reduce<Map<string, Ink[]>>(
    (found, ink) => {
      const value = ink.data[attribute];
      return found.set(value, [...(found.get(value) ?? []), ink]);
    },
    new Map(),
  );
  return new Map(
    [...values].map(([value, inks]) => {
      return [value, getUnion(inks)!];
    }),
  );
}

/** The boxes under an attribute on one frame. Classic if no theme is named. */
export function getBoxes({
  attribute,
  ...shot
}: Readonly<{
  attribute: string;
  frame: number;
  input: Input;
  themeName?: string;
}>): Map<string, Box> {
  return getBoxesFromMarkup({ attribute, markup: shelterStage.draw(shot) });
}
