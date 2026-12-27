import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { isBox } from "@/views/DataPageView/layout/BlockMoves/fitBlock";
import { PageRows } from "@/views/DataPageView/layout/PageRows/PageRows";
import type { BlockActionContext } from "@/views/DataPageView/editor/BlockActions/BlockAction.types";

/** Says where a block is, after it has moved. */
export function describePlace({ state, position }: BlockActionContext): string {
  const $position = state.doc.resolve(position);
  const { parent } = $position;
  const place = $position.index() + 1;
  const count = parent.childCount;
  if (parent.type.name === "column") {
    const { row, index } = BlockMoves.getColumnPlace(state.doc, position)!;
    const column = index + 1;
    const columnCount = row.childCount;
    return t`Column ${column} of ${columnCount}, block ${place} of ${count}`;
  }
  if (!isBox(parent)) {
    return t`Block ${place} of ${count}`;
  }
  return ["info", "warning"].includes(parent.attrs.surface)
    ? t`In the callout, block ${place} of ${count}`
    : t`In the box, block ${place} of ${count}`;
}

/** Says how wide the column of a block is. */
export function describeWidth({ state, position }: BlockActionContext): string {
  const place = BlockMoves.getColumnPlace(state.doc, position);
  const width = place
    ? PageRows.getColumnWidths(place.row)[place.index]!
    : DataPageDocument.WIDTH_UNITS;
  const share = i18n.number(width / DataPageDocument.WIDTH_UNITS, {
    style: "percent",
  });
  return t`Column width ${share}`;
}
