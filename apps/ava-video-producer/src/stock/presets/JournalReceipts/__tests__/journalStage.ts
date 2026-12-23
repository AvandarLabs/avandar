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
  makeClassicTheme,
  makePresetStage,
  type StageOptions,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { JournalReceipts } from "../JournalReceipts";
import { DEFAULT_INPUT, fixtures } from "../JournalReceipts.fixtures";
import { inputSchema, type Input } from "../JournalReceipts.schema";

/** Five receipts in the reverse order of their notes, all named alike. */
const REVERSED: Input = {
  ...DEFAULT_INPUT,
  entries: Array.from({ length: 5 }, (_, index) => {
    return { id: `note ${index + 1}`, label: "Retained note" };
  }),
  receipts: Array.from({ length: 5 }, (_, index) => {
    return { entryId: `note ${5 - index}`, label: "Receipt" };
  }),
};

/** Every word at its longest, in the widest letter all themes hold. */
const WIDEST: Input = {
  ...DEFAULT_INPUT,
  entries: Array.from({ length: 5 }, (_, index) => {
    return { id: `${"W".repeat(11)}${index + 1}`, label: "W".repeat(24) };
  }),
  receipts: Array.from({ length: 5 }, (_, index) => {
    return { entryId: `${"W".repeat(11)}${index + 1}`, label: "W".repeat(20) };
  }),
};

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: DEFAULT_INPUT,
  "default in rows": { ...DEFAULT_INPUT, foldDirection: "vertical" },
  "no receipts": fixtures[1].input,
  "no receipts in columns": {
    ...fixtures[1].input,
    foldDirection: "horizontal",
  },
  dense: fixtures[2].input,
  "dense in rows": { ...fixtures[2].input, foldDirection: "vertical" },
  changed: fixtures[3].input,
  reversed: REVERSED,
  "reversed in rows": { ...REVERSED, foldDirection: "vertical" },
  widest: WIDEST,
  "widest in rows": { ...WIDEST, foldDirection: "vertical" },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

const STAGE = makePresetStage<Input>({
  presetId: "journal-receipts",
  Preset: JournalReceipts,
  inputSchema,
  themes: [
    // Curves that hardly move at first, or hardly move after that.
    ...Object.entries({
      "slow-start": [0.9, 0, 1, 0.4],
      "fast-start": [0, 0.9, 0.1, 1],
    }).map(([name, easing]) => {
      const steps = ["travel", "entrance", "reveal"].map((step) => {
        return [step, { easing }];
      });
      return makeClassicTheme({
        name,
        semantic: { motion: Object.fromEntries(steps) },
      });
    }),
    // Every duration endless, and a stagger of endless times nothing.
    makeClassicTheme({
      name: "tempo-0-together",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
    makeClassicTheme({
      name: "clear-colors",
      semantic: { color: { elevated: "#ffffff40", ground: "#0b121940" } },
    }),
  ],
});

/** The preset under each of its themes. */
export const { themeNames, makeElement, draw, getTheme, getMotion } = STAGE;

/** The least opacity that can be told from nothing. */
export const VISIBLE_OPACITY = 0.1;

/** The parts of one drawn frame, each read when a test asks for it. */
export type JournalFrame = {
  markup: string;
  readonly ink: Ink[];
  /** The visible words. */
  readonly texts: DrawnText[];
  /** Each entry's own note and tab, by its identity. */
  readonly notes: Map<string, Ink[]>;
  /** How far each entry's tab stands out, in order. */
  readonly rises: number[];
  /** Each receipt's ink in authored order, empty while it has none. */
  readonly receipts: Ink[][];
};

/** Everything painted inside elements with a data name, and a value of it. */
export function getInkWithData({
  ink,
  name,
  value,
}: Readonly<{ ink: readonly Ink[]; name: string; value?: string }>): Ink[] {
  return ink.filter(({ data }) => {
    return value === undefined ? name in data : data[name] === value;
  });
}

/** Reads something the first time it is asked for, and keeps it. */
function _once<Value>(read: () => Value): () => Value {
  const kept: Value[] = [];
  return () => {
    if (kept.length === 0) {
      kept.push(read());
    }
    return kept[0];
  };
}

function _readFrame(options: Readonly<StageOptions<Input>>): JournalFrame {
  const markup = draw(options);
  if (/NaN|Infinity/.test(markup)) {
    throw new Error(`f${options.frame} draws something that is no number`);
  }
  const { entries, receipts } = options.input;
  const readInk = _once(() => {
    return getPaintedInkFromMarkup(markup);
  });
  return {
    markup,
    get ink() {
      return readInk();
    },
    get texts() {
      return getDrawnStockPaintFromMarkup(markup).texts;
    },
    get notes() {
      return new Map(
        entries.map(({ id }) => {
          const name = "data-journal-entry";
          return [id, getInkWithData({ ink: readInk(), name, value: id })];
        }),
      );
    },
    get rises() {
      return [...markup.matchAll(/data-tab-rise="([^"]+)"/g)].map(
        ([, rise]) => {
          return Number(rise);
        },
      );
    },
    get receipts() {
      return receipts.map(({ entryId }) => {
        const name = "data-receipt";
        return getInkWithData({ ink: readInk(), name, value: entryId });
      });
    },
  };
}

/** The frames read so far under one theme, by input. */
type ThemeFrames = {
  themeName: string | undefined;
  byInput: Map<Input, Map<number, JournalFrame>>;
};
const KEPT: ThemeFrames = { themeName: undefined, byInput: new Map() };

/**
 * Draws one frame and sorts its paint. A frame that was read before under the
 * same theme is not drawn again.
 */
export function readFrame(
  options: Readonly<StageOptions<Input>>,
): JournalFrame {
  const { frame, input, themeName } = options;
  if (KEPT.themeName !== themeName) {
    KEPT.themeName = themeName;
    KEPT.byInput.clear();
  }
  const frames = KEPT.byInput.get(input) ?? new Map<number, JournalFrame>();
  const read = frames.get(frame) ?? _readFrame(options);
  KEPT.byInput.set(input, frames.set(frame, read));
  return read;
}

/** The frames a receipt departs and docks on. */
export function getCues({
  name,
  index,
  themeName,
}: Readonly<{ name: InputName; index: number; themeName: string }>): {
  departAt: number;
  dockAt: number;
} {
  const { staggerScale, tempo } = getTheme(themeName).semantic.motion;
  const { length } = INPUTS[name].receipts;
  const widest = Math.floor(40 / Math.max(1, length - 1));
  // No stagger at all stays none, however slow the tempo.
  const themed = staggerScale === 0 ? 0 : (10 * staggerScale) / tempo;
  const step = Math.min(widest, Math.round(themed));
  const departAt = 60 + index * Math.max(10, step);
  return { departAt, dockAt: departAt + 20 };
}

/** Whether a theme draws its lines by hand. */
export function isHandDrawn(themeName: string): boolean {
  return getTheme(themeName).semantic.sketch.shape.roughness > 0;
}

/** The strongest opacity among some paint, 0 without any. */
export function getOpacity(ink: ReadonlyArray<{ opacity: number }>): number {
  return Math.max(0, ...ink.map(prop("opacity")));
}

/**
 * The inputs a theme can draw. The studio fonts hold neither Chinese nor
 * Greek, so they refuse those identities.
 */
export function getNames(themeName: string): InputName[] {
  const names = Object.keys(INPUTS) as InputName[];
  return themeName.endsWith("studio")
    ? names.filter((name) => {
        return !name.startsWith("dense") && name !== "changed";
      })
    : names;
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

/** The box around some paint that has to be there. */
export function getBox(ink: readonly Ink[]): Box {
  const box = getUnion(ink);
  if (!box) {
    throw new Error("There is no paint");
  }
  return box;
}

/** A box grown on every side. */
export function grow(box: Readonly<Box>, by: number): Box {
  return {
    left: box.left - by,
    top: box.top - by,
    right: box.right + by,
    bottom: box.bottom + by,
  };
}

/**
 * The inputs under a theme that show every way receipts travel in. How long
 * their words are has no part in that.
 */
export function getMovingNames(themeName: string): InputName[] {
  const names = ["default", "changed", "reversed", "reversed in rows"] as const;
  return names.filter((name) => {
    return getNames(themeName).includes(name);
  });
}
