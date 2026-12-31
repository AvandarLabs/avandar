import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { BlockFit } from "@/views/DataPageView/layout/BlockMoves/BlockFit";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type { BlockActionContext } from "@/views/DataPageView/editor/BlockActions/BlockAction.types";

/** Says where a block is, after it has moved. */
export function describePlace({ state, position }: BlockActionContext): string {
  const $position = state.doc.resolve(position);
  const { parent } = $position;
  const place = $position.index() + 1;
  const count = parent.childCount;
  const canvasPlace = CanvasItems.getPlace(state.doc, position);
  if (canvasPlace) {
    const { x, y } = CanvasItems.getBox(canvasPlace.item);
    const across = i18n.number(x / DataPageDocument.WIDTH_UNITS, {
      style: "percent",
    });
    return t`On the canvas area, ${across} across and ${y} pixels down`;
  }
  if (parent.type.name === "column") {
    const { row, index } = BlockMoves.getColumnPlace(state.doc, position)!;
    const column = index + 1;
    const columnCount = row.childCount;
    return t`Column ${column} of ${columnCount}, block ${place} of ${count}`;
  }
  if (!BlockFit.isBox(parent)) {
    return t`Block ${place} of ${count}`;
  }
  return ["info", "warning"].includes(parent.attrs.surface)
    ? t`In the callout, block ${place} of ${count}`
    : t`In the box, block ${place} of ${count}`;
}
