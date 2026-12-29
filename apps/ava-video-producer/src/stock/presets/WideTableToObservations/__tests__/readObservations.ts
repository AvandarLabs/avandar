import { prop } from "@avandar/utils";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getGroupMarkup,
  getMarkValues,
} from "../../RepeatingBlocksToTable/__tests__/readTable";

/** From here on a word counts as readable. */
const READABLE = 0.9;

/** One group of a frame, or nothing if the frame does not have it. */
export function getGroup({
  markup,
  mark,
  value,
}: Readonly<{ markup: string; mark: string; value?: string }>): string {
  const name = value === undefined ? mark : `${mark}="${value}"`;
  return getGroupMarkup({ markup, mark: name }) ?? "";
}

/** The words of a part of a frame, in the order they are painted. */
export function getLabels(markup: string): string[] {
  return getWordsFromMarkup(markup).map(prop("label"));
}

/** Every word of a part of a frame with the box it is painted in. */
export function listPlacedWords(
  markup: string,
): Array<{ label: string; place: string }> {
  return getWordsFromMarkup(markup).map(
    ({ label, left, top, right, bottom }) => {
      return { label, place: [label, left, top, right, bottom].join(" ") };
    },
  );
}

/** The words of a part of a frame that are not readable yet. */
export function listUnreadable(markup: string): string[] {
  return listWordOpacities(markup)
    .filter(({ opacity }) => {
      return opacity < READABLE;
    })
    .map(prop("label"));
}

/**
 * The opacity a mark or a group is painted with inside a frame: the product
 * of its own and every surrounding one. 0 when the frame does not have it.
 */
export function getOpacityOfMark({
  markup,
  mark,
}: Readonly<{ markup: string; mark: string }>): number {
  const start = markup.search(new RegExp(`<\\w+[^>]* ${mark}[= >]`));
  if (start < 0) {
    return 0;
  }
  const end = markup.indexOf(">", start) + 1;
  const open = [...markup.slice(0, end).matchAll(/<(\/?)\w+[^>]*?(\/?)>/g)];
  return open
    .reduce<number[]>((stack, [tag, closing, selfClosing], index) => {
      if (closing) {
        return stack.slice(0, -1);
      }
      // The mark itself counts, even where it is a shape without content.
      return selfClosing && index < open.length - 1
        ? stack
        : [...stack, Number(tag.match(/ opacity="([^"]*)"/)?.[1] ?? 1)];
    }, [])
    .reduce((product, opacity) => {
      return product * opacity;
    }, 1);
}

/** The rows of a frame from the top down, by the places of their cells. */
export function getRowKeys(markup: string): string[] {
  return getMarkValues({ markup, mark: "data-row" });
}

/** How many cells the result has kept and left out so far. */
export function getTally(markup: string): { kept: number; omitted: number } {
  const [kept, omitted] = ["data-kept", "data-omitted"].map((mark) => {
    return Number(getMarkValues({ markup, mark })[0] ?? Number.NaN);
  });
  return { kept, omitted };
}
