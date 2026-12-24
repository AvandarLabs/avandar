import { propEq } from "@avandar/utils";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import {
  getPaintedInkFromMarkup,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { ProvenancePeelback } from "../ProvenancePeelback";
import { DEFAULT_INPUT, fixtures } from "../ProvenancePeelback.fixtures";
import { inputSchema, type Input } from "../ProvenancePeelback.schema";

/** The accent the stage draws with. */
export const ACCENT = "#51a7ff";

/** The default input with some words of its selected source replaced. */
function _withSelected(words: Partial<Input["sources"][number]>): Input {
  const [selected, ...others] = DEFAULT_INPUT.sources;
  return { ...DEFAULT_INPUT, sources: [{ ...selected, ...words }, ...others] };
}

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  minimum: fixtures[1].input,
  "widest fan of three": fixtures[2].input,
  changed: fixtures[3].input,
  "locators off": { ...DEFAULT_INPUT, showLocators: false },
  "no excerpt": _withSelected({ excerpt: "" }),
  "blank excerpt": _withSelected({ excerpt: "  " }),
  "no title": _withSelected({ title: "" }),
  "no title or excerpt": _withSelected({ title: "", excerpt: "" }),
  "fan of three": {
    ...DEFAULT_INPUT,
    sources: [
      ...DEFAULT_INPUT.sources,
      { id: "plan", title: "Shelf plan", locator: "Bay C", excerpt: "Labels" },
    ],
    selectedSourceId: "notes",
  },
  "first of three": { ...fixtures[2].input, selectedSourceId: "item-0" },
  "last of three": { ...fixtures[2].input, selectedSourceId: "item-2" },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

/** Every input's name. */
export const INPUT_NAMES = Object.keys(INPUTS) as InputName[];

const STAGE = makePresetStage<Input>({
  presetId: "provenance-peelback",
  Preset: ProvenancePeelback,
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
    /tempo|stagger|travel|reveal|entrance|loop-fade-30|slowest/.test(name)
  );
});

/** One source sheet: its unturned box, its turn and the box that holds both. */
export type Sheet = { x: number; y: number; angle: number; box: Box };

/** What one frame paints. */
export type PeelbackFrame = {
  markup: string;
  ink: Ink[];
  /** Words of the claim, and of each source by its place in the input. */
  claimTexts: DrawnText[];
  sourceTexts: Array<DrawnText & { source: number }>;
  claim: Box;
  sheets: Sheet[];
};

const SHEET_WIDTH = 400;

function _getSheet({
  markup,
  input,
  index,
}: Readonly<{ markup: string; input: Input; index: number }>): Sheet {
  const { id } = input.sources[index];
  const [, x, y] = markup.match(
    new RegExp(
      `data-source-sheet="${id}" transform="translate\\(([^ ]*) ([^)]*)\\)"`,
    ),
  )!;
  const own = markup.slice(markup.indexOf(`data-source-sheet="${id}"`));
  const angle = Number(own.match(/rotate\(([^ ]*) /)?.[1] ?? 0);
  const height = id === input.selectedSourceId ? 250 : 220;
  const radians = (Math.abs(angle) * Math.PI) / 180;
  const [sine, cosine] = [Math.sin(radians), Math.cos(radians)];
  const reachX = (SHEET_WIDTH * cosine + height * sine) / 2;
  const reachY = (SHEET_WIDTH * sine + height * cosine) / 2;
  const centerX = Number(x) + SHEET_WIDTH / 2;
  const centerY = Number(y) + height / 2;
  return {
    x: Number(x),
    y: Number(y),
    angle,
    box: {
      left: centerX - reachX,
      right: centerX + reachX,
      top: centerY - reachY,
      bottom: centerY + reachY,
    },
  };
}

type FrameOptions = { name: InputName; frame: number; themeName?: string };

const MARKUP = new Map<string, string>();
const FRAMES = new Map<string, PeelbackFrame>();

function _getKey({ name, frame, themeName }: Readonly<FrameOptions>): string {
  return `${themeName ?? "classic"}/${name}/${frame}`;
}

function _readMarkup(options: Readonly<FrameOptions>): string {
  const { name, ...rest } = options;
  const key = _getKey(options);
  const markup = MARKUP.get(key) ?? draw({ ...rest, input: INPUTS[name] });
  if (/NaN|Infinity/.test(markup)) {
    throw new Error(`f${options.frame} draws something that is no number`);
  }
  MARKUP.set(key, markup);
  return markup;
}

/** Where the claim and the sheets stand on one frame, without their words. */
export function readPlaces(
  options: Readonly<FrameOptions>,
): Pick<PeelbackFrame, "claim" | "sheets"> {
  const input: Input = INPUTS[options.name];
  const markup = _readMarkup(options);
  const [, x, y] = markup.match(
    /data-summary-strip="statement" transform="translate\(([^ ]*) ([^)]*)\)"/,
  )!;
  const [left, top] = [Number(x), Number(y)];
  return {
    claim: { left, top, right: left + 400, bottom: top + 250 },
    sheets: input.sources.map((_, index) => {
      return _getSheet({ markup, input, index });
    }),
  };
}

/** The words of each source, or of the claim for an index of -1. */
function _getTexts({
  markup,
  input,
}: Readonly<{ markup: string; input: Input }>): Array<
  DrawnText & { source: number }
> {
  // Sheets, claim and link are siblings, so each part stands on its own. Only
  // bare sheets turn, never words, and the reader of words knows no turn.
  return markup
    .replace(/ transform="rotate\([^"]*\)"/g, "")
    .split(/(?=<g data-(?:source-sheet|summary-strip|focal-citation)=)/)
    .filter((part) => {
      return /^<g data-(?:source-sheet|summary-strip)=/.test(part);
    })
    .flatMap((part) => {
      const id = part.match(/^<g data-source-sheet="([^"]*)"/)?.[1];
      const source = input.sources.findIndex(propEq("id", id ?? ""));
      return getDrawnStockPaintFromMarkup(`<svg>${part}</svg>`).texts.map(
        (text) => {
          return { ...text, source: id === undefined ? -1 : source };
        },
      );
    })
    .filter(({ label }) => {
      return label.trim() !== "";
    });
}

function _readNewFrame(options: Readonly<FrameOptions>): PeelbackFrame {
  const input: Input = INPUTS[options.name];
  const markup = _readMarkup(options);
  const texts = _getTexts({ markup, input });
  return {
    markup,
    ink: getPaintedInkFromMarkup(markup),
    claimTexts: texts.filter(({ source }) => {
      return source < 0;
    }),
    sourceTexts: texts.filter(({ source }) => {
      return source >= 0;
    }),
    ...readPlaces(options),
  };
}

/** Draws one frame and sorts its paint. */
export function readFrame(options: Readonly<FrameOptions>): PeelbackFrame {
  const key = _getKey(options);
  const read = FRAMES.get(key) ?? _readNewFrame(options);
  FRAMES.set(key, read);
  return read;
}

/** The paint that carries a data name. */
export function getInk({
  ink,
  name,
}: Readonly<{ ink: readonly Ink[]; name: string }>): Ink[] {
  return ink.filter(({ data }) => {
    return name in data;
  });
}

/** The room each line's letters take, for what stands between two lines. */
export function getLineBoxes(text: Readonly<DrawnText>): Box[] {
  const { fontSize, left, right, lines } = text;
  return lines.map(({ baselineY = Number.NaN }) => {
    return {
      left,
      right,
      top: baselineY - 0.785 * fontSize,
      bottom: baselineY + 0.21 * fontSize,
    };
  });
}

/** The index of the selected source. */
export function getSelectedIndex(name: InputName): number {
  const { sources, selectedSourceId } = INPUTS[name];
  return sources.findIndex(propEq("id", selectedSourceId));
}
