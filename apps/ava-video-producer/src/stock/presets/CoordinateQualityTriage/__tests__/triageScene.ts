import {
  getWordsFromMarkup,
  type Word,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { triageStage } from "./triageStage";

/** Something painted for one row, named by the row's ID. */
export type Mark = { row: string; box: Box };
/** Everything of one frame that could collide. */
export type Scene = {
  markup: string;
  ink: Ink[];
  words: Word[];
  /** The keys that have left their rows. */
  keys: Mark[];
  /** The keys at the rows. */
  sources: Mark[];
};

/** The visible things that carry one `data-*` name, a box for each value. */
export function getMarks({
  ink,
  name,
}: Readonly<{ ink: readonly Ink[]; name: string }>): Mark[] {
  const named = ink.filter(({ data, opacity }) => {
    return data[name] !== undefined && opacity > 0.02;
  });
  const rows = new Set(
    named.map(({ data }) => {
      return data[name];
    }),
  );
  return [...rows].map((row) => {
    const own = named.filter(({ data }) => {
      return data[name] === row;
    });
    return { row, box: getUnion(own)! };
  });
}

/** Draws one frame and reads what is painted on it. */
export function getScene(shot: Parameters<typeof triageStage.draw>[0]): Scene {
  const markup = triageStage.draw(shot);
  const ink = getPaintedInkFromMarkup(markup);
  return {
    markup,
    ink,
    words: getWordsFromMarkup(markup),
    keys: [
      ...getMarks({ ink, name: "data-moving-row-key" }),
      ...getMarks({ ink, name: "data-point-key" }),
    ],
    sources: getMarks({ ink, name: "data-source-key" }),
  };
}

/** Whether a word is the number in the middle of one of these keys. */
export function isNumberOfKey({
  word,
  keys,
}: Readonly<{ word: Word; keys: readonly Mark[] }>): boolean {
  const [x, y] = [(word.left + word.right) / 2, (word.top + word.bottom) / 2];
  return (
    /^\d$/.test(word.label) &&
    keys.some(({ box }) => {
      return (
        Math.abs(x - (box.left + box.right) / 2) < 1.5 &&
        Math.abs(y - (box.top + box.bottom) / 2) < 2.5
      );
    })
  );
}

/** How far two round things stand apart, by the boxes around them. */
export function getRoundGap([one, other]: readonly [Box, Box]): number {
  const [across, down] = [
    (one.left + one.right - other.left - other.right) / 2,
    (one.top + one.bottom - other.top - other.bottom) / 2,
  ];
  const radii = (one.right - one.left + other.right - other.left) / 2;
  return Math.hypot(across, down) - radii;
}

/** Pairs of keys that touch, named by row. */
export function listTouchingKeys([these, those]: readonly [
  readonly Mark[],
  readonly Mark[],
]): string[] {
  return these.flatMap((one) => {
    return those.flatMap((other) => {
      const isTouching =
        one !== other &&
        isOverlapping(one.box, other.box) &&
        getRoundGap([one.box, other.box]) < 0;
      return isTouching ? [`"${one.row}" on "${other.row}"`] : [];
    });
  });
}
