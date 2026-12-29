import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { SharedReadingCircles } from "../SharedReadingCircles";
import {
  changedInput,
  DEFAULT_INPUT,
  denseInput,
  minimumInput,
} from "../SharedReadingCircles.fixtures";
import { inputSchema, type Input } from "../SharedReadingCircles.schema";
import type {
  Box,
  Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { prop } from "@avandar/utils";

/** Draws the preset under every theme its tests use. */
export const readingStage = makeCardStage<Input>({
  presetId: "shared-reading-circles",
  Preset: SharedReadingCircles,
  inputSchema,
  typeSteps: ["3xs", "xs", "2xl"],
});

const LETTERS = ["a", "b", "c", "d", "e", "f", "g", "h"];

/** Four books and eight readers with names in Latin letters. */
const FOUR_TABLES: Input = {
  ...DEFAULT_INPUT,
  learners: LETTERS.map((id) => {
    return { id, label: `Alexandria Qu. ${id.toUpperCase()}` };
  }),
  books: ["1", "2", "3", "4"].map((id) => {
    return {
      id: `book-${id}`,
      label: `The long way home ${id}`,
      pageLabel: `Chapter ${id}, the night train`,
    };
  }),
  readingGroups: [
    { bookId: "book-1", learnerIds: ["a", "b", "c", "d"] },
    { bookId: "book-2", learnerIds: ["e", "f"] },
    { bookId: "book-3", learnerIds: ["g"] },
    { bookId: "book-4", learnerIds: ["h"] },
  ],
};

/** Inputs by what each one shows. */
export const READING_INPUTS = {
  /** Two books on the front shelf and three readers for each. */
  default: DEFAULT_INPUT,
  /** One book from the side shelf for four readers, without counts. */
  changed: changedInput,
  /** Four books on the front shelf and the longest labels. */
  dense: denseInput,
  minimum: minimumInput,
  /** Four books on the front shelf. */
  frontFour: FOUR_TABLES,
  /** Four books from the side shelf, one carrier after the other. */
  sideFour: { ...FOUR_TABLES, startingShelf: "side" },
  /** Three readers around one of two books from the side shelf. */
  sideThree: { ...DEFAULT_INPUT, startingShelf: "side" },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const READING_INPUT_NAMES = Object.keys(READING_INPUTS) as ReadonlyArray<
  keyof typeof READING_INPUTS
>;

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawReading({
  input = READING_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return readingStage.draw({ input, ...shot });
}

/** The texts of a frame. */
export function listTexts(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(drawReading(shot)).map(prop("label"));
}

/** Everything a frame paints under one mark, or under one value of it. */
export function getMarkedInk({
  markup,
  name,
  value,
}: Readonly<{ markup: string; name: string; value?: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === value;
  });
}

/** The room that everything under one value of a mark takes. */
export function getMarkedBox(
  options: Readonly<{ markup: string; name: string; value?: string }>,
): Box | undefined {
  return getUnion(getMarkedInk(options));
}

/** When the book of a table is lifted, lands, opens, and has a page turned. */
export type TableFrames = {
  lift: number;
  landed: number;
  opening: number;
  opened: number;
  turn: number;
  turned: number;
};

/** The frames that the brief gives the table of a group. */
export function getTableFrames({
  input,
  index,
}: Readonly<{ input: Input; index: number }>): TableFrames {
  return input.startingShelf === "front"
    ? {
        lift: 44,
        landed: 94,
        opening: 94,
        opened: 108,
        turn: 116,
        turned: 132,
      }
    : {
        lift: 28 + 18 * index,
        landed: 51 + 18 * index,
        opening: Math.max(104, 51 + 18 * index),
        opened: 118,
        turn: 126,
        turned: 142,
      };
}

/** The middle of a table. */
export function getTableX({
  markup,
  bookId,
}: Readonly<{ markup: string; bookId: string }>): number {
  const { left, right } = getMarkedBox({
    markup,
    name: "data-reading-table",
    value: bookId,
  })!;
  return (left + right) / 2;
}

/** Where a group of the drawing stands. */
export function getPlace({
  markup,
  name,
  value,
}: Readonly<{ markup: string; name: string; value: string }>): {
  x: number;
  y: number;
} {
  const [, x, y] =
    markup.match(
      new RegExp(
        `${name}="${value}"[^>]*transform="translate\\(([-.\\de]+) ([-.\\de]+)\\)"`,
      ),
    ) ?? [];
  return { x: Number(x), y: Number(y) };
}

/** The dense input holds characters that the studio fonts do not have. */
export function getPaintThemesForInput(name: string): string[] {
  return readingStage.paintThemes.filter((themeName) => {
    return name !== "dense" || !themeName.includes("studio");
  });
}
