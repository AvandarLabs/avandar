import type { Input } from "./TermLimitedRevenueShare.schema";

/** The room of a text, from the first baseline of its smallest letters. */
type WordRoom = Readonly<{
  /** Its left edge. */
  x: number;
  /** Its first baseline. */
  y: number;
  /** How wide it is. */
  width: number;
  /** Most lines it may take. */
  maxLines: number;
  /** The level no letter hangs below. */
  bottom: number;
}>;

/** Where one period is drawn. */
export type PeriodPlace = Readonly<{
  /** The upper left corner of its bar. */
  bar: Readonly<{ x: number; y: number }>;
  /** The room of its name. */
  name: WordRoom;
  /** Where its amounts stand. */
  amounts: Readonly<{
    /** The left edge of the first one. */
    x: number;
    /** From one amount to the next. */
    step: number;
    /** The room each one has. */
    width: number;
    /** Whether they stand beside the bar, or under its scale. */
    isBeside: boolean;
  }>;
}>;

/** Where everything stands that depends on the layout. */
export type RevenueLayout = Readonly<{
  /** Both periods, in their order. */
  periods: readonly PeriodPlace[];
  /** The sign for the end of the agreement, over the first bar. */
  sign: Readonly<{
    /** The middle of its handle. */
    y: number;
    /** The first baseline of its words. */
    wordsY: number;
    /** The level no letter of its words hangs below. */
    bottom: number;
    /** The left edge of the room for its words. */
    left: number;
    /** The right edge of that room. */
    right: number;
  }>;
}>;

/** The size of a bar that stands for all receipts of a period. */
export const BAR = {
  /** All receipts. */
  width: 340,
  /** The same for both periods. */
  height: 40,
} as const;

/** From the bottom of a bar to its scale, and to the numbers of the scale. */
export const SCALE = {
  /** The line of the scale. */
  line: 9,
  /** The end of its ticks. */
  tick: 15,
  /** The top of its numbers. */
  numbers: 19,
} as const;

/** Both ways to place the periods. */
export const REVENUE_LAYOUTS: Record<
  Input["arrangementLayout"],
  RevenueLayout
> = {
  "side-by-side": {
    periods: [80, 540].map((x) => {
      return {
        bar: { x, y: 288 },
        name: { x, y: 178, width: BAR.width, maxLines: 3, bottom: 214 },
        amounts: { x, step: 115, width: 90, isBeside: false },
      };
    }),
    sign: { y: 238, wordsY: 243, bottom: 280, left: 80, right: 530 },
  },
  stacked: {
    periods: [
      { bar: 236, name: 164 },
      { bar: 391, name: 343 },
    ].map((y) => {
      return {
        bar: { x: 80, y: y.bar },
        name: {
          x: 80,
          y: y.name,
          width: 800,
          maxLines: 2,
          bottom: y.name + 16,
        },
        amounts: { x: 450, step: 150, width: 125, isBeside: true },
      };
    }),
    sign: { y: 198, wordsY: 203, bottom: 230, left: 80, right: 880 },
  },
};

/** The words that stand in the same place in both layouts. */
export const WORD_ROOMS = {
  /** What the picture is about. */
  title: { x: 60, y: 45, width: 840, maxLines: 2, bottom: 72 },
  /** The unit of every number. */
  unit: { x: 60, y: 92, width: 840, maxLines: 1, bottom: 108 },
  /** What a whole bar stands for. */
  receipts: { x: 60, y: 120, width: 840, maxLines: 2, bottom: 140 },
  /** The note at the foot of the stage. */
  example: { x: 60, y: 580, width: 840, maxLines: 2, bottom: 598 },
} as const satisfies Record<string, WordRoom>;

/** The key to the parts of a bar, from the left as in the bars. */
export const LEGEND = {
  /** The left edge of the first swatch. */
  x: 60,
  /** The upper edge of the swatches. */
  y: 500,
  /** From one swatch to the next. */
  step: 290,
  /** How wide and how high a swatch is. */
  swatch: 12,
  /** The room of a name, measured from its swatch. */
  name: { x: 20, y: 511, width: 260, maxLines: 3, bottom: 558 },
} as const;
