import { prop } from "@avandar/utils";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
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
  type StageOptions,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { ChartFocusEdit } from "../ChartFocusEdit";
import { DEFAULT_INPUT, fixtures } from "../ChartFocusEdit.fixtures";
import { inputSchema, type Input } from "../ChartFocusEdit.schema";

const [, { input: MINIMUM }, { input: DENSE }, { input: CHANGED }] = fixtures;

/** The accent every stage draws bars in. */
export const ACCENT = "#51a7ff";

function _makeCategories(
  rows: ReadonlyArray<readonly [label: string, value: number]>,
): Input["categories"] {
  return rows.map(([label, value], index) => {
    return { id: `row-${index}`, label, value };
  });
}

/** Five names as long as the schema allows, in words, letters and tails. */
const LONG_ROWS: Input = {
  ...DEFAULT_INPUT,
  categories: _makeCategories([
    ["Outreach team supplies", 6200],
    ["Vaccine carriers, cold", 10000],
    ["Paper intake forms (A)", 0],
    ["Printed clinic posters", 9700],
    ["Label rolls for vials.", 9000],
  ]),
  axisMaximum: 10000,
  focusId: "row-1",
  showBeforeGuide: true,
};

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  changed: CHANGED,
  minimum: MINIMUM,
  dense: DENSE,
  direct: { ...DEFAULT_INPUT, treatment: "direct-labels", focusId: null },
  "long-rows": LONG_ROWS,
  "long-rows-focus": { ...LONG_ROWS, treatment: "focus" },
  // Bars that end at the maximum rule, just before it and far before it.
  endpoints: {
    ...DEFAULT_INPUT,
    categories: _makeCategories([
      ["Zero", 0],
      ["Nine tenths", 90],
      ["Nearly all", 97],
      ["Everything", 100],
      ["Everything else", 100],
    ]),
    axisMaximum: 100,
    focusId: "row-0",
  },
  // The longest numbers a value can be written with.
  "long-numbers": {
    ...DEFAULT_INPUT,
    categories: _makeCategories([
      ["Long", 9999.123456789],
      ["Longest", 1.2345678901234568e-300],
      ["Whole", 10000],
      ["Ones", 1111.1111111111],
      ["Cut", 8765.4321],
    ]),
    axisMaximum: 10000,
    focusId: "row-0",
  },
  "wide-letters": {
    ...LONG_ROWS,
    categories: LONG_ROWS.categories.map((category, index) => {
      return {
        ...category,
        label: index % 2 ? "@".repeat(22) : "WWWWWW WWWWWWWWWWWW WW",
      };
    }),
    focusId: "row-1",
  },
  "nameless-focus": {
    ...DEFAULT_INPUT,
    categories: DEFAULT_INPUT.categories.map((category) => {
      return category.id === "ink" ? { ...category, label: "" } : category;
    }),
  },
  "hidden-values": { ...LONG_ROWS, showValueLabels: false },
  "widest-scale": { ...DEFAULT_INPUT, axisMaximum: 1.7976931348623157e308 },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

const TRACKED_THEMES = [
  // Letter spacing on both text roles, and past the widest a theme can name.
  makeClassicTheme({
    name: "tracked-everywhere",
    semantic: {
      text: {
        graphic: {
          data: { letterSpacing: 0.4 },
          value: { letterSpacing: 0.4 },
        },
      },
    },
  }),
  makeClassicTheme({
    name: "tracked-past-widest",
    semantic: { text: { graphic: { data: { letterSpacing: 0.6 } } } },
  }),
  {
    name: "tracked-and-tall-studio",
    themeId: "figtree-studio",
    patches: [
      {
        other: {
          video: {
            semantic: {
              text: {
                graphic: { data: { letterSpacing: 0.4, lineHeight: 3.5 } },
              },
            },
          },
        },
      },
    ],
  },
];

/** A type step in a font with measured letters. */
const LARGE_STUDIO_FIGURES = {
  name: "large-studio-figures",
  themeId: "inter-studio",
  patches: [{ fontSizes: { xs: "96px" } }],
};

const STAGE = makePresetStage<Input>({
  presetId: "chart-focus-edit",
  Preset: ChartFocusEdit,
  inputSchema,
  themes: [
    ...makeStockTextExtremes({
      fontSizeSteps: ["3xs", "xs"],
      textRoles: ["value"],
    }),
    LARGE_STUDIO_FIGURES,
    ...TRACKED_THEMES,
    makeClassicTheme({
      name: "light-ground",
      semantic: {
        color: { ground: "#ffffff", surface: "#eef2f5", line: "#b8c4cc" },
      },
    }),
    makeClassicTheme({
      name: "transparent-surfaces",
      semantic: {
        color: {
          ground: "#0b121940",
          surface: "#101e2840",
          elevated: "#14263240",
        },
      },
    }),
    makeClassicTheme({
      name: "no-guides",
      semantic: { alpha: { guide: 0, dimmed: 0 } },
    }),
    // Outside the tempo's own range, where nothing may get out of order.
    makeClassicTheme({
      name: "tempo-0.5",
      semantic: {
        motion: { tempo: 0.5, staggerScale: 3, loopFade: { graphic: 30 } },
      },
    }),
    // A tempo of 0 makes every duration endless, and 0 frames of it nothing
    // a number stands for.
    makeClassicTheme({ name: "tempo-0", semantic: { motion: { tempo: 0 } } }),
    makeClassicTheme({
      name: "tempo-0-together",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
  ],
});

/** The chart under each of its themes. */
export const { themeNames, makeElement, draw, getTheme, getMotion } = STAGE;

/** The four themes that ship. */
export const BUILT_IN_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
];

/** One name or number as it is painted, with the row it belongs to. */
export type RowText = Box & { id: string; text: DrawnText };

/** The parts of one drawn frame the chart's rules are read from. */
export type ChartFrame = {
  markup: string;
  /** Everything painted but text, with each rule cut where it is open. */
  ink: Ink[];
  texts: DrawnText[];
  bars: Map<string, Box>;
  names: RowText[];
  numbers: RowText[];
};

/** Cuts an upright line into the pieces its dashes leave of it. */
function _getPiecesFromLine({
  line,
  dashes,
}: Readonly<{ line: Ink; dashes: readonly number[] }>): Ink[] {
  return dashes.reduce<{ pieces: Ink[]; y: number }>(
    ({ pieces, y }, length, index) => {
      const bottom = Math.min(line.bottom, y + length);
      const isDrawn = index % 2 === 0 && bottom > y;
      return {
        pieces: isDrawn ? [...pieces, { ...line, top: y, bottom }] : pieces,
        y: y + length,
      };
    },
    { pieces: [], y: line.top },
  ).pieces;
}

/** The upright rules as they are painted, open where their dashes leave off. */
function _readRules({
  markup,
  ink,
}: Readonly<{ markup: string; ink: readonly Ink[] }>): Ink[] {
  return [
    ...markup.matchAll(/<g data-rule="([^"]*)"[^>]*>([\s\S]*?)<\/g>/g),
  ].flatMap(([, rule, drawn]) => {
    const line = getUnion(
      ink.filter(({ data }) => {
        return data["data-rule"] === rule;
      }),
    );
    const own = ink.find(({ data }) => {
      return data["data-rule"] === rule;
    });
    const pattern = drawn.match(/stroke-dasharray="([^"]*)"/)?.[1];
    if (!line || !own) {
      return [];
    }
    const whole = { ...own, ...line };
    return pattern
      ? _getPiecesFromLine({
          line: whole,
          dashes: pattern.split(/[\s,]+/).map(Number),
        })
      : [whole];
  });
}

/** Text with an ID of its row on it, in the order of the rows. */
function _readRowTexts({
  markup,
  texts,
  marker,
  words,
}: Readonly<{
  markup: string;
  /** What each row's text says, by the ID of its row. */
  words: ReadonlyMap<string, string>;
  texts: readonly DrawnText[];
  marker: "category-label" | "value-label";
}>): RowText[] {
  const pattern = new RegExp(
    marker === "category-label"
      ? `<g data-category-label="([^"]*)" transform="translate\\(([^ ]*) ([^)]*)\\)"`
      : `<text[^>]*data-value-label="([^"]*)"[^>]*>(?:<tspan x="([^"]*)" y="([^"]*)")?`,
    "g",
  );
  return [...markup.matchAll(pattern)].flatMap(([tag, id, dx, dy]) => {
    const x = Number(dx ?? tag.match(/\sx="([^"]*)"/)?.[1]);
    const y = Number(dy ?? tag.match(/\sy="([^"]*)"/)?.[1]);
    const text = texts.find((candidate) => {
      const { baselineY = Number.NaN } = candidate.lines[0];
      const isNear = x >= candidate.left - 12 && x <= candidate.right + 12;
      const isLevel = Math.abs(baselineY - y) < 0.01;
      return candidate.label === words.get(id) && isLevel && isNear;
    });
    return text ? [{ ...getLetterBoxFromDrawnText(text), id, text }] : [];
  });
}

/** The boxes of all bars, by the ID of their category. */
function _readBars(markup: string): ChartFrame["bars"] {
  return new Map(
    [...markup.matchAll(/<rect data-chart-bar="([^"]*)"([^>]*)>/g)].map(
      ([, id, attributes]) => {
        const [x, y, width, height] = ["x", "y", "width", "height"].map(
          (name) => {
            return Number(
              attributes.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1],
            );
          },
        );
        return [id, { left: x, top: y, right: x + width, bottom: y + height }];
      },
    ),
  );
}

/** Draws one frame and finds its bars, rules, names and numbers. */
export function readFrame(options: Readonly<StageOptions<Input>>): ChartFrame {
  const markup = draw(options);
  const { categories } = options.input;
  // The path reader knows no exponents. Such a bar is as good as empty.
  const allInk = getPaintedInkFromMarkup(
    markup.replace(/="[\d.]+e-\d+"/g, '="0"'),
  );
  const { texts } = getDrawnStockPaintFromMarkup(markup);
  const isRule = ({ data }: Ink): boolean => {
    return "data-rule" in data;
  };
  return {
    markup,
    ink: [
      ...allInk.filter((piece) => {
        return !isRule(piece);
      }),
      ..._readRules({ markup, ink: allInk }),
    ],
    texts,
    bars: _readBars(markup),
    names: _readRowTexts({
      markup,
      texts,
      marker: "category-label",
      words: new Map(
        categories.map(({ id, label }) => {
          return [id, label];
        }),
      ),
    }),
    numbers: _readRowTexts({
      markup,
      texts,
      marker: "value-label",
      words: new Map(
        categories.map(({ id, value }) => {
          return [id, String(value)];
        }),
      ),
    }),
  };
}

/** Whether a theme's font has every character of an input. */
export function isDrawable({
  themeName,
  input,
}: Readonly<{ themeName: string; input: Input }>): boolean {
  const isStudio = /studio/.test(themeName);
  return (
    !isStudio ||
    input.categories.map(prop("label")).every((label) => {
      return /^[\x20-\x7e]*$/.test(label);
    })
  );
}

/** Frames from one to another, both included. */
export function getFrames({
  from,
  to,
  step = 1,
}: Readonly<{ from: number; to: number; step?: number }>): number[] {
  return Array.from(
    { length: Math.floor((to - from) / step) + 1 },
    (_, index) => {
      return from + index * step;
    },
  );
}
