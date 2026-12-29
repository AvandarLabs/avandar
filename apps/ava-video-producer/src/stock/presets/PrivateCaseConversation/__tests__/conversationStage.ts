import { propEq } from "@avandar/utils";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { PrivateCaseConversation } from "../PrivateCaseConversation";
import { DEFAULT_INPUT, fixtures } from "../PrivateCaseConversation.fixtures";
import { inputSchema, type Input } from "../PrivateCaseConversation.schema";
import {
  getOverlap,
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "./getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
  type StageOptions,
} from "./makePresetStage";

/** The gap in the wall that the supporter leaves through. */
export const OPENING: Box = { left: 617, top: 310, right: 631, bottom: 450 };
/** Where the supporter ends up, and the chairs' fixed feet. */
export const WAITING_X = 780;

const NAMELESS: Input = {
  ...DEFAULT_INPUT,
  people: DEFAULT_INPUT.people.map((person) => {
    return { ...person, label: "" };
  }),
};
/** Words that only just fail to share a line, so labels take every line. */
const LOOSE: Input = {
  ...DEFAULT_INPUT,
  people: DEFAULT_INPUT.people.map((person) => {
    return { ...person, label: "WWWWWW WWWWWWWWWW WWWWWW" };
  }),
  requestLabel: "WWWWWWWWWW WWWWWWWWWW WWWWWWWWWW WWWWWWW",
  roomLabels: {
    meeting: "WWWWWWWWWWWW WWWWWWWWWWWWW",
    waiting: "WWWWWWWWWWWW WWWWWWWWWWWWW",
  },
  copy: {
    acknowledgement: "WWWWWWWW WWWWWWWWW WWWWWWWW WWWWWWWWWW",
    hold: "WWWWWWWWWW WWWWWWWWWW WWWWWWWWWW WWWWW",
    example: "WWWWWWWWWW WWWWWWWWWW WWWWWWWWWW WWWWW",
  },
};

/** A title that no longer fits on its one line with its letters set apart. */
const WIDE_TITLE: Input = {
  ...LOOSE,
  roomLabels: {
    ...LOOSE.roomLabels,
    meeting: `${"\u4f1a".repeat(12)} ${"\u8bae".repeat(13)}`,
  },
};

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  door: { ...DEFAULT_INPUT, partition: "door" },
  dense: fixtures[2].input,
  loose: LOOSE,
  "wide-title": WIDE_TITLE,
  nameless: NAMELESS,
  "screen-hidden": { ...DEFAULT_INPUT, showWaitingSupporter: false },
  "door-hidden": fixtures[3].input,
} satisfies Record<string, Input>;

/** A complete input of the preset. */
export type ConversationInput = Input;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

/** Every input's name. */
const INPUT_NAMES = Object.keys(INPUTS) as InputName[];

/**
 * The inputs that fit a theme's font. Measured fonts lack the wide title's
 * characters. They also refuse the longest words where their letters are set
 * as far apart as a theme may.
 */
export function getInputNames(themeName: string): InputName[] {
  return INPUT_NAMES.filter((name) => {
    const isLongest = name === "dense" || name === "loose";
    return !(
      (name === "wide-title" && themeName.endsWith("-studio")) ||
      (isLongest && themeName === "widest-tracking-inter-studio")
    );
  });
}

const STAGE = makePresetStage<Input>({
  presetId: "private-case-conversation",
  Preset: PrivateCaseConversation,
  inputSchema,
  themes: [
    // Below the tempo's own range, where only the order has to hold.
    makeClassicTheme({
      name: "tempo-0.75",
      semantic: { motion: { tempo: 0.75 } },
    }),
    makeClassicTheme({
      name: "slow-overshoot",
      semantic: {
        motion: {
          tempo: 0.8,
          travel: { easing: [0.34, 1.56, 0.64, 1] },
          entrance: { easing: [0.34, 1.56, 0.64, 1] },
        },
      },
    }),
    makeClassicTheme({
      name: "bubble-wide-corners",
      semantic: { corner: { scale: 4 } },
    }),
    makeClassicTheme({
      name: "round-panel-corners",
      semantic: { corner: { panel: 400 } },
    }),
  ],
});

/** The conversation under each of its themes. */
export const { themeNames, makeElement, draw, getMotion, getTheme } = STAGE;

/** The parts of one drawn frame that say who is where. */
export type ConversationFrame = {
  markup: string;
  texts: DrawnText[];
  ink: Ink[];
  /** The door or the screen. Undefined while none of it is drawn. */
  separator: Box | undefined;
  /** What the wall, the door or the screen paints inside the opening. */
  blocked: Box | undefined;
  supporter: Box | undefined;
  supporterX: number;
  /** The supporter's name, as far as it can be seen. */
  tag: DrawnText | undefined;
};

/** Ink with one `data-*` name around it, and one value if any is given. */
export function getInkByData({
  ink,
  name,
  value,
}: Readonly<{ ink: readonly Ink[]; name: string; value?: string }>): Ink[] {
  return ink.filter(({ data }) => {
    return value === undefined ? name in data : data[name] === value;
  });
}

function _readMarkup({
  markup,
  input,
}: Readonly<{ markup: string; input: Input }>): ConversationFrame {
  const ink = getPaintedInkFromMarkup(markup);
  const { texts } = getDrawnStockPaintFromMarkup(markup);
  const separator = getUnion(
    getInkByData({ ink, name: "data-separator-shape" }),
  );
  const { id, label } = input.people.find(propEq("role", "supporter"))!;
  const anchor = markup.match(
    new RegExp(`data-person-anchor="${id}"[^>]* cx="([^"]*)"`),
  );
  return {
    markup,
    ink,
    texts,
    separator,
    blocked: getUnion(
      getInkByData({ ink, name: "data-partition" }).flatMap((part) => {
        const cut = getOverlap(part, OPENING);
        return cut ? [cut] : [];
      }),
    ),
    supporter: getUnion(getInkByData({ ink, name: "data-person", value: id })),
    supporterX: Number(anchor?.[1]),
    // Names may repeat. The supporter's is the one under the table.
    tag: texts.find((text) => {
      return text.label === label && text.top > 440 && text.top < 530;
    }),
  };
}

/** The last frame read. Most frames of a sweep look like the one before. */
const LAST_READ = new Map<Input, ConversationFrame>();

/** Draws one frame and finds the supporter, their name and the partition. */
export function readFrame(
  options: Readonly<StageOptions<Input>>,
): ConversationFrame {
  const markup = draw(options);
  const last = LAST_READ.get(options.input);
  if (last?.markup === markup) {
    return last;
  }
  const read = _readMarkup({ markup, input: options.input });
  LAST_READ.set(options.input, read);
  return read;
}
