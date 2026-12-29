import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  getWrappedSlotFromHint,
  withContainer,
} from "../../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SNAPSHOT_CELL_INSET, SNAPSHOT_MOST_LINES } from "./useSnapshotType";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../../textFit/textFit.types";
import type { SnapshotCellState } from "../getSnapshotCellFromFrame";
import type { SnapshotType } from "./useSnapshotType";
import type { ReactNode } from "react";

type Props = {
  cell: SnapshotCellState;
  type: SnapshotType;
  fit: Pick<TextFitHint, "slotId" | "fieldPath">;
  box: TextFitContainer;
  /** The published card, if the cell stands in it. */
  card: TextFitContainer | undefined;
};

/** The room inside a cell, and inside the card's round corners as well. */
function _getFitInsideCard({
  fit,
  box,
  card,
  room,
  role,
}: Readonly<
  Pick<Props, "fit" | "box" | "card"> & {
    role: ResolvedTypeStyle;
    room: Pick<
      Parameters<typeof getWrappedSlotFromHint>[0],
      "text" | "x" | "y" | "width" | "fontSize" | "maxLines"
    >;
  }
>): TextFitHint {
  if (!card) {
    return { ...fit, container: box };
  }
  const slot = getWrappedSlotFromHint({
    ...room,
    item: "publication-snapshot-slice",
    tokenPath: "text.graphic.data",
    role,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { ...fit, container: box },
  });
  const inCard = withContainer({ slot, container: card });
  return {
    ...fit,
    bounds: getIntersectedStockBounds(
      slot.availableBounds ?? STOCK_TEXT_CANVAS,
      inCard.availableBounds ?? STOCK_TEXT_CANVAS,
    ),
  };
}

/** The value of a cell, on the same baseline as every other in its row. */
export function SnapshotCellText({
  cell,
  type: { type, baseline, bottom },
  ...place
}: Readonly<Props>): ReactNode {
  const color = useCardInk("surface");
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const room = {
    text: cell.value,
    x: cell.left + SNAPSHOT_CELL_INSET,
    y: cell.top + baseline,
    width: cell.width - 2 * SNAPSHOT_CELL_INSET,
    fontSize: type.fontSize,
    maxLines: SNAPSHOT_MOST_LINES,
  };
  const fit = _getFitInsideCard({ ...place, room, role });
  return (
    <LabelInRoom {...{ ...room, fit, color }} bottom={cell.top + bottom} />
  );
}
