import test from "node:test";
import { prop } from "@avandar/utils";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getQuarterFrames,
  makeClassicTheme,
  makePresetStage,
  type StageOptions,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { SharedFoundation } from "../SharedFoundation";
import { DEFAULT_INPUT, fixtures } from "../SharedFoundation.fixtures";
import { inputSchema, type Input } from "../SharedFoundation.schema";

/** The widest words, and names and traits that break into three lines. */
const WIDE_WORDS: Input = {
  ...DEFAULT_INPUT,
  approaches: [
    { id: "wide", label: "W".repeat(24), distinction: "Y".repeat(36) },
    {
      id: "broken",
      label: "WWWWW WWWWWWWWWWWWW WWWW",
      distinction: "WWWWWWWWWWWW WWWWWWWWWWWW WWWWWWWWWW",
    },
  ],
  sharedPrinciple: "WWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWW",
};

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  dense: fixtures[2].input,
  changed: fixtures[3].input,
  "wide words": WIDE_WORDS,
  "join without a connector": { ...DEFAULT_INPUT, openingConnector: "" },
  "join without traits": { ...DEFAULT_INPUT, showDistinctTraits: false },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

const STAGE = makePresetStage<Input>({
  presetId: "shared-foundation",
  Preset: SharedFoundation,
  inputSchema,
  themes: [
    makeClassicTheme({
      name: "smooth-easing-profile",
      semantic: { motion: { easingProfile: "smooth" } },
    }),
    // Curves that hardly move at first, or hardly move after that.
    ...Object.entries({
      "slow-start": [0.9, 0, 1, 0.4],
      "fast-start": [0, 0.9, 0.1, 1],
    }).map(([name, easing]) => {
      return makeClassicTheme({
        name,
        semantic: { motion: { travel: { easing } } },
      });
    }),
    // Every duration endless, and a stagger of endless times nothing.
    makeClassicTheme({
      name: "tempo-0-together",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
    makeClassicTheme({
      name: "clear-slab-color",
      semantic: { color: { elevated: "#ffffff40" } },
    }),
  ],
});

/** The preset under each of its themes. */
export const { themeNames, makeElement, draw, getTheme } = STAGE;

/** Whether a theme draws its lines by hand. */
export function isHandDrawn(themeName: string): boolean {
  return getTheme(themeName).semantic.sketch.shape.roughness > 0;
}

/** The parts of one drawn frame. */
export type FoundationFrame = {
  markup: string;
  ink: Ink[];
  /** The visible words, read only when a test asks for them. */
  readonly texts: DrawnText[];
  /** Each approach's own card, in order, without its words. */
  cards: Ink[][];
  /** Everything the base paints: the pieces' fills, borders and lower edge. */
  slab: Ink[];
  /** Each approach's support, empty while it has no paint. */
  supports: Ink[][];
};

function _getInkWithData({
  ink,
  name,
  value,
}: Readonly<{ ink: readonly Ink[]; name: string; value?: string }>): Ink[] {
  return ink.filter(({ data }) => {
    return value === undefined ? name in data : data[name] === value;
  });
}

/** The last frame read. Most frames of a sweep look like the one before. */
const LAST_READ = new Map<Input, FoundationFrame>();

/** Draws one frame and sorts its paint. */
export function readFrame(
  options: Readonly<StageOptions<Input>>,
): FoundationFrame {
  const markup = draw(options);
  const last = LAST_READ.get(options.input);
  if (last?.markup === markup) {
    return last;
  }
  const ink = getPaintedInkFromMarkup(markup);
  const ids = options.input.approaches.map(prop("id"));
  const getById = (name: string): Ink[][] => {
    return ids.map((value) => {
      return _getInkWithData({ ink, name, value });
    });
  };
  const read: FoundationFrame = {
    markup,
    ink,
    get texts() {
      return getDrawnStockPaintFromMarkup(markup).texts;
    },
    cards: getById("data-approach"),
    slab: _getInkWithData({ ink, name: "data-foundation-slab" }),
    supports: getById("data-foundation-support"),
  };
  LAST_READ.set(options.input, read);
  return read;
}

/** The gap between the two halves, and how far each stands from the middle. */
export function getGap(frame: Readonly<FoundationFrame>): {
  left: number;
  right: number;
} {
  const [left, right] = ["data-foundation-left", "data-foundation-right"].map(
    (name) => {
      return getUnion(_getInkWithData({ ink: frame.slab, name }));
    },
  );
  return { left: 480 - left!.right, right: right!.left - 480 };
}

/** The least opacity that can be told from nothing. */
export const VISIBLE_OPACITY = 0.1;

/** The strongest opacity among some paint, 0 without any. */
export function getOpacity(ink: ReadonlyArray<{ opacity: number }>): number {
  return Math.max(0, ...ink.map(prop("opacity")));
}

/**
 * The inputs a theme can draw. The studio fonts hold no Chinese, so they
 * refuse the dense words.
 */
export function getNames(themeName: string): InputName[] {
  const names = Object.keys(INPUTS) as InputName[];
  return themeName.endsWith("studio")
    ? names.filter((name) => {
        return name !== "dense";
      })
    : names;
}

/**
 * Frames from one to another, both included. Only the default input is read
 * on quarter frames, since words have no part in how anything moves.
 */
export function getSweep({
  name,
  from,
  to,
}: Readonly<{ name: InputName; from: number; to: number }>): number[] {
  return getQuarterFrames({ from, to }).filter((_, index, { length }) => {
    return name === "default" || index % 8 === 0 || index === length - 1;
  });
}

/** Registers one test per theme. */
export function testUnderEveryTheme(
  claim: string,
  check: (themeName: string) => void,
): void {
  themeNames.forEach((themeName) => {
    test(`${claim} under ${themeName}`, () => {
      check(themeName);
    });
  });
}

/** The painted height of a box, 0 without one. */
export function getHeight(box: Readonly<Box> | undefined): number {
  return box ? box.bottom - box.top : 0;
}
