import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getOverlap } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { MinimumCountMapSuppression } from "../MinimumCountMapSuppression";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../MinimumCountMapSuppression.fixtures";
import { inputSchema, type Input } from "../MinimumCountMapSuppression.schema";
import type { Word } from "../../GroupedValuePicker/__tests__/listWordClashes";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

const cardStage = makeCardStage<Input>({
  presetId: "minimum-count-map-suppression",
  Preset: MinimumCountMapSuppression,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "2xl"],
});

/**
 * Draws the preset under every theme its tests use. The helpers that measure
 * texts refuse masked ones, so masks are kept under another name.
 */
export const suppressionStage = {
  ...cardStage,
  /** One frame as markup, with every mask named by `data-mask`. */
  draw: (shot: Parameters<typeof cardStage.draw>[0]): string => {
    return cardStage.draw(shot).replaceAll(" clip-path=", " data-mask=");
  },
};

const DENSE = fixtures[2].input;

/** Inputs by what each one shows. */
export const SUPPRESSION_INPUTS = {
  /** 2 is held back, 6 is released, then a zero and no data. */
  default: DEFAULT_INPUT,
  /** Three cells and nothing to release. */
  minimum: fixtures[1].input,
  /** Six cells with the longest words. */
  dense: DENSE,
  /** Nothing is released, and the local counts are hidden. */
  changed: fixtures[3].input,
  /** Both counts are held back while they show. */
  stricter: { ...DEFAULT_INPUT, minimum: 7 },
  /** A count that just reaches the rule. */
  equal: { ...DEFAULT_INPUT, minimum: 6 },
  /** The local counts are hidden, and one is released. */
  hidden: { ...DEFAULT_INPUT, showLocalCounts: false },
  /** A released 2. */
  two: { ...DEFAULT_INPUT, minimum: 2 },
  /** Every count is held back. */
  small: {
    ...DEFAULT_INPUT,
    minimum: 20,
    cells: DEFAULT_INPUT.cells.map((cell, index) => {
      return { ...cell, count: index + 1 };
    }),
  },
  /** Six released counts as wide as they get, and the widest names. */
  released: {
    ...DENSE,
    cells: DENSE.cells.map((cell, index) => {
      return { ...cell, label: "WWWWW WWWW WWWWW", count: 95 + index };
    }),
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const SUPPRESSION_INPUT_NAMES = Object.keys(
  SUPPRESSION_INPUTS,
) as ReadonlyArray<keyof typeof SUPPRESSION_INPUTS>;

/** Everything a frame draws on the public side. It is drawn last. */
export function getPublicMarkup(markup: string): string {
  const start = markup.indexOf("<g data-public-map=");
  const end = markup.lastIndexOf("</g></svg>");
  return `<svg>${start < 0 ? "" : markup.slice(start, end)}</svg>`;
}

/** The card of a cell, on the local or on the public side. */
export function getCard({
  index,
  isPublic,
}: Readonly<{ index: number; isPublic: boolean }>): Box {
  const left = (isPublic ? 550 : 40) + (index % 2) * 190;
  const top = 170 + Math.floor(index / 2) * 100;
  return { left, top, right: left + 170, bottom: top + 76 };
}

/** A released count, and the parts of it that its mask lets through. */
export type Release = { index: number; word: Word; visible: Box[] };

/** The counts that travel or have landed, in the order of the cells. */
export function getReleasesFromMarkup(markup: string): Release[] {
  const parts = markup.split("<g data-release-cell=").slice(1);
  return parts.map((part) => {
    const [text] = part.match(/<text .*?<\/text>/)!;
    const [word] = getWordsFromMarkup(`<svg>${text}</svg>`);
    const [, clipId] = part.match(/data-mask="url\(#([^)]*)\)"/) ?? [];
    const [, rects] =
      markup.match(new RegExp(`<clipPath id="${clipId}">(.*?)</clipPath>`)) ??
      [];
    const windows = [...(rects ?? "").matchAll(/<rect ([^>]*)>/g)].map(
      ([, attributes]) => {
        const [x, y, width, height] = ["x", "y", "width", "height"].map(
          (name) => {
            const [, value] = ` ${attributes}`.match(
              new RegExp(` ${name}="([^"]*)"`),
            )!;
            return Number(value);
          },
        );
        return { left: x, top: y, right: x + width, bottom: y + height };
      },
    );
    return {
      index: Number(part.match(/^"(\d+)"/)![1]),
      word,
      visible: clipId
        ? windows.flatMap((window) => {
            return getOverlap(word, window) ?? [];
          })
        : [word],
    };
  });
}
