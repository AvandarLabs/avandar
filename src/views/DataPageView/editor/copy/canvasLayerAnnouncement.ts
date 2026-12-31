import { t } from "@lingui/core/macro";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type { BlockActionContext } from "@/views/DataPageView/editor/BlockActions/BlockAction.types";

/** Announces the item's new layer after a `CanvasActions` reorder. */
export function canvasLayerAnnouncement({
  state,
  position,
}: BlockActionContext): string {
  const { area, index } = CanvasItems.getPlace({ doc: state.doc, position })!;
  const place = index + 1;
  const count = area.childCount;
  return t`Layer ${place} of ${count}`;
}
