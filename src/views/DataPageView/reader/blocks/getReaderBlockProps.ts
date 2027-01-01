import { getNumberPlaceAttributes } from "../../blocks/getNumberPlaceAttributes";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { NumberPlace } from "$/models/DataPage/reader/getNumberPlaces/getNumberPlaces";
import type { CSSProperties } from "react";

type Options = {
  block: Exclude<DataPageDocument.Block, { type: "unknown" }>;
  isOnPage?: boolean;
  numberPlace?: NumberPlace;
  usualHeight?: number;
  className?: string;
};

function _pixels(length: number | undefined): string | undefined {
  return length === undefined ? undefined : `${length}px`;
}

/** Sets the shared page styles and tile identity on a reader's block element. */
export function getReaderBlockProps({
  block,
  isOnPage,
  numberPlace,
  usualHeight,
  className,
}: Readonly<Options>) {
  const height =
    block.type === "canvas" || block.type === "gadget"
      ? block.height
      : undefined;
  const spaceAbove = _pixels(block.spaceAbove);
  const style =
    spaceAbove !== undefined || height !== undefined || usualHeight !== undefined
      ? ({
          "--block-space-above": spaceAbove,
          "--block-height": _pixels(height),
          "--usual-height": _pixels(usualHeight),
        } as CSSProperties)
      : undefined;
  return {
    className,
    "data-tile-id": block.id,
    "data-page-wide":
      isOnPage && "wide" in block && block.wide ? "" : undefined,
    "data-page-gadget": block.type === "gadget" ? block.kind : undefined,
    "data-page-align": "align" in block ? JSON.stringify(block.align) : undefined,
    ...getNumberPlaceAttributes(numberPlace),
    style,
  };
}
