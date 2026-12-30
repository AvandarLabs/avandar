import { propEq } from "@avandar/utils";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Word } from "../../GroupedValuePicker/__tests__/listWordClashes";

/** Everything painted that carries a mark, as one box for each value. */
export function getBoxesByMark({
  markup,
  mark,
}: Readonly<{ markup: string; mark: string }>): ReadonlyMap<string, Box> {
  const inks = getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return data[mark] !== undefined;
  });
  const values = [
    ...new Set(
      inks.map(({ data }) => {
        return data[mark];
      }),
    ),
  ];
  return new Map(
    values.map((value) => {
      const own = inks.filter(({ data }) => {
        return data[mark] === value;
      });
      return [value, getUnion(own)!];
    }),
  );
}

/** The painted words whose middle lies in a box. */
export function getWordsInBox({
  markup,
  box,
}: Readonly<{ markup: string; box: Box }>): Word[] {
  return getWordsFromMarkup(markup).filter(({ left, right, top, bottom }) => {
    const [x, y] = [(left + right) / 2, (top + bottom) / 2];
    return isInside({ left: x, right: x, top: y, bottom: y }, box);
  });
}

/** The frame without what is on its way, which stands on its own card. */
export function getStill(markup: string): string {
  const group = getGroupMarkup({ markup, mark: "data-travelers" });
  return group === undefined ? markup : markup.replace(group, "");
}

/** The values of a mark in the order they are painted, each one once. */
export function getMarkValues({
  markup,
  mark,
}: Readonly<{ markup: string; mark: string }>): string[] {
  return [
    ...new Set(
      [...markup.matchAll(new RegExp(` ${mark}="([^"]*)"`, "g"))].map(
        ([, value]) => {
          return value;
        },
      ),
    ),
  ];
}

/** What each cell says, by its section and field. Empty cells say "". */
export function getCellTexts(frameMarkup: string): Record<string, string> {
  const markup = getStill(frameMarkup);
  const cells = getBoxesByMark({ markup, mark: "data-output-cell" });
  return Object.fromEntries(
    [...cells].map(([key, box]) => {
      const labels = getWordsInBox({ markup, box }).map(({ label }) => {
        return label;
      });
      return [key, labels.join(" ")];
    }),
  );
}

/** The outlines of a mark, and whether each one is dashed. */
export function getDashedMarks({
  markup,
  mark,
}: Readonly<{ markup: string; mark: string }>): string[] {
  return [
    ...markup.matchAll(new RegExp(`<rect[^>]*${mark}="([^"]*)"[^>]*>`, "g")),
  ]
    .filter(([tag]) => {
      return tag.includes("stroke-dasharray");
    })
    .map(([, value]) => {
      return value;
    });
}

/** The part of a frame's markup from one group to the end of it. */
export function getGroupMarkup({
  markup,
  mark,
}: Readonly<{ markup: string; mark: string }>): string | undefined {
  const start = markup.search(new RegExp(`<g[^>]* ${mark}[= >]`));
  if (start < 0) {
    return undefined;
  }
  const tags = [...markup.slice(start).matchAll(/<(\/?)g\b[^>]*?(\/?)>/g)];
  const { end } = tags.reduce<{ depth: number; end: number | undefined }>(
    (state, { 0: tag, 1: closing, 2: selfClosing, index }) => {
      if (state.end !== undefined || selfClosing) {
        return state;
      }
      const depth = state.depth + (closing ? -1 : 1);
      return { depth, end: depth === 0 ? index + tag.length : undefined };
    },
    { depth: 0, end: undefined },
  );
  return markup.slice(start, start + end!);
}

/** The least opacity a label is painted with, or undefined without it. */
export function getOpacity({
  markup,
  label,
}: Readonly<{ markup: string; label: string }>): number | undefined {
  const opacities = listWordOpacities(markup)
    .filter(propEq("label", label))
    .map(({ opacity }) => {
      return opacity;
    });
  return opacities.length === 0 ? undefined : Math.min(...opacities);
}

/** The values that are on their way, by section and field. */
export function getTravelers(markup: string): ReadonlyMap<string, Box> {
  const group = getGroupMarkup({ markup, mark: "data-travelers" });
  return group === undefined
    ? new Map()
    : getBoxesByMark({ markup: group, mark: "data-traveling-value" });
}

/** The painted marks of a frame that carry one of these names. */
export function getInksByMark({
  markup,
  mark,
}: Readonly<{ markup: string; mark: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return data[mark] !== undefined;
  });
}
