import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import {
  getOverlap,
  getPaintedInkFromMarkup,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { FieldConflictChoice } from "../FieldConflictChoice";
import { DEFAULT_INPUT, fixtures } from "../FieldConflictChoice.fixtures";
import { inputSchema, type Input } from "../FieldConflictChoice.schema";

/** The accent the stage draws with. */
export const ACCENT = "#51a7ff";

type Choice = string | null;

/** Four fields with these choices, every value and name its own. */
function _makeRows({
  choices,
  ...rest
}: Readonly<{ choices: readonly Choice[] } & Partial<Input>>): Input {
  return {
    ...DEFAULT_INPUT,
    ...rest,
    fields: choices.map((chosenSourceId, index) => {
      return {
        id: `field-${index}`,
        label: `Field ${index}`,
        candidates: [
          { sourceId: "register", value: `Old value ${index}` },
          { sourceId: "notes", value: `New value ${index}` },
        ],
        chosenSourceId,
      };
    }),
  };
}

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  changed: fixtures[3].input,
  "right winners on a rail": _makeRows({
    choices: ["notes", "register", "notes", "notes"],
  }),
  "right winners in brackets": _makeRows({
    choices: ["notes", "register", "notes", "notes"],
    decisionStyle: "selection-bracket",
  }),
  "losers hidden on a rail": _makeRows({
    choices: ["notes", "register", "notes", "notes"],
    showRetainedAlternatives: false,
  }),
  "open rows between": _makeRows({
    choices: [null, "notes", null, "notes"],
    showRetainedAlternatives: false,
  }),
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

/** Every input's name. */
export const INPUT_NAMES = Object.keys(INPUTS) as InputName[];

const STAGE = makePresetStage<Input>({
  presetId: "field-conflict-choice",
  Preset: FieldConflictChoice,
  inputSchema,
  themes: [
    ...makeStockTextExtremes({ fontSizeSteps: ["3xs"] }),
    makeClassicTheme({
      name: "tempo-0-together",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
    makeClassicTheme({
      name: "clear-colors",
      semantic: { color: { surface: "#ffffff40", elevated: "#ffffff40" } },
    }),
  ],
});

/** The preset under each of its themes. */
export const { themeNames, draw, makeElement, getTheme } = STAGE;

/** The themes that move things in another way or at another pace. */
export const MOTION_THEMES: readonly string[] = themeNames.filter((name) => {
  return (
    name === "classic" ||
    /tempo|stagger|travel|reveal|loop-fade-30|slowest/.test(name)
  );
});

/** One side of a row, and what of it can be seen. */
export type Card = {
  row: number;
  source: number;
  box: Box;
  opacity: number;
  isClipped: boolean;
  texts: DrawnText[];
};

/** What one frame paints. */
export type ConflictFrame = {
  markup: string;
  ink: Ink[];
  /** Every word, or the part of it that no other card cuts off. */
  texts: DrawnText[];
  cards: Card[];
};

type FrameOptions = { name: InputName; frame: number; themeName?: string };

/** The part of the canvas a clip leaves of what it is on. */
function _getClip({
  markup,
  part,
}: Readonly<{ markup: string; part: string }>): Box | undefined {
  const id = part.match(/^<g[^>]*clip-path="url\(#([^)]*)\)"/)?.[1];
  const rect = markup
    .split(`<clipPath id="${id}">`)[1]
    ?.match(/<rect[^>]*>/)?.[0];
  if (id === undefined || rect === undefined) {
    return undefined;
  }
  const read = (side: string): number => {
    return Number(rect.match(new RegExp(` ${side}="([^"]*)"`))![1]);
  };
  return {
    left: read("x"),
    top: read("y"),
    right: read("x") + read("width"),
    bottom: read("y") + read("height"),
  };
}

function _getCard({
  markup,
  part,
  input,
}: Readonly<{ markup: string; part: string; input: Input }>): Card {
  const opacity = part.match(/^<g[^>]* opacity="([^"]*)"/)?.[1] ?? 1;
  const id = part.match(/data-candidate-source="([^"]*)"/)![1];
  const clip = _getClip({ markup, part });
  const bare = part.replace(/ clip-path="[^"]*"/, "");
  // The card's own fill is painted first, and it keeps its exact shape.
  const [{ left, top, right, bottom }] = getPaintedInkFromMarkup(
    `<svg>${bare.replace(/ opacity="[^"]*"/, "")}</svg>`,
  );
  return {
    row: Math.round((top - 136) / 122),
    source: input.sources.findIndex((source) => {
      return source.id === id;
    }),
    box: { left, top, right, bottom },
    opacity: Number(opacity),
    isClipped: clip !== undefined,
    texts: getDrawnStockPaintFromMarkup(`<svg>${bare}</svg>`).texts.flatMap(
      (text) => {
        const seen = clip ? getOverlap(text, clip) : text;
        return seen && text.label !== "" ? [{ ...text, ...seen }] : [];
      },
    ),
  };
}

const FRAMES = new Map<string, ConflictFrame>();

function _readNewFrame({
  name,
  frame,
  themeName,
}: Readonly<FrameOptions>): ConflictFrame {
  const markup = draw({ frame, input: INPUTS[name], themeName });
  if (/NaN|Infinity/.test(markup)) {
    throw new Error(`f${frame} draws something that is no number`);
  }
  const groups = markup
    .split(/(?=<g[^>]*><(?:rect|g)[^>]*data-candidate-source=)/)
    .slice(1)
    .map(_getGroup);
  const cards = groups.map((part) => {
    return _getCard({ markup, part, input: INPUTS[name] });
  });
  const rest = groups.reduce((left, part) => {
    return left.replace(part, "");
  }, markup);
  const headings = getDrawnStockPaintFromMarkup(rest).texts.filter(
    ({ label }) => {
      return label !== "";
    },
  );
  return {
    markup,
    ink: getPaintedInkFromMarkup(markup),
    texts: [
      ...headings,
      ...cards.flatMap(({ texts }) => {
        return texts;
      }),
    ],
    cards,
  };
}

/** The first group of some markup, up to its own closing tag. */
function _getGroup(markup: string): string {
  const tags = [...markup.matchAll(/<g\b[^>]*?(\/?)>|<\/g>/g)];
  const { end } = tags.reduce<{ depth: number; end: number | undefined }>(
    ({ depth, end: found }, tag) => {
      const step = tag[0] === "</g>" ? -1 : tag[1] === "/" ? 0 : 1;
      const isEnd = found === undefined && depth + step === 0;
      return {
        depth: depth + step,
        end: isEnd ? tag.index + tag[0].length : found,
      };
    },
    { depth: 0, end: undefined },
  );
  return markup.slice(0, end);
}

/** Draws one frame and sorts its paint. */
export function readFrame(options: Readonly<FrameOptions>): ConflictFrame {
  const { name, frame, themeName = "classic" } = options;
  const key = `${themeName}/${name}/${frame}`;
  const read = FRAMES.get(key) ?? _readNewFrame({ name, frame, themeName });
  FRAMES.set(key, read);
  return read;
}

/**
 * Only where the cards stand, by field and source. It reads the boxes of a
 * smooth theme and is far quicker than `readFrame`.
 */
export function readPlaces({
  name,
  frame,
  themeName,
}: Readonly<FrameOptions>): Array<
  Pick<Card, "row" | "source"> & { x: number }
> {
  const { fields, sources } = INPUTS[name];
  const markup = draw({ frame, input: INPUTS[name], themeName });
  return [
    ...markup.matchAll(
      /<rect data-candidate-source="([^"]*)" data-field="([^"]*)"[^>]*? x="([^"]*)"/g,
    ),
  ].map(([, sourceId, fieldId, x]) => {
    return {
      row: fields.findIndex(({ id }) => {
        return id === fieldId;
      }),
      source: sources.findIndex(({ id }) => {
        return id === sourceId;
      }),
      x: Number(x),
    };
  });
}

/** The two cards of one row by their place in the input. */
export function getRow({
  cards,
  row,
}: Readonly<{ cards: readonly Card[]; row: number }>): Card[] {
  return cards
    .filter((card) => {
      return card.row === row;
    })
    .sort((first, second) => {
      return first.source - second.source;
    });
}

/** The chosen side of every row, or -1 for an open one. */
export function getChosenSides(name: InputName): number[] {
  const { fields, sources } = INPUTS[name];
  return fields.map(({ chosenSourceId }) => {
    return sources.findIndex(({ id }) => {
      return id === chosenSourceId;
    });
  });
}
