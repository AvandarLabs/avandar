import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

type Marked = {
  markup: string;
  /** The `data-*` name to look for, and its value unless any will do. */
  mark: { name: string; value?: string };
};

/** Everything a frame paints under one `data-*` mark. */
export function getMarkedInk({
  markup,
  mark: { name, value },
}: Readonly<Marked>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === value;
  });
}

/** The box around all of it, or undefined around nothing. */
export function getMarkedBox(marked: Readonly<Marked>): Box | undefined {
  return getUnion(getMarkedInk(marked));
}
