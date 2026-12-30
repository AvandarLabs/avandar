import { CellSign } from "../CellSign/CellSign";
import { getCardPlace } from "../getCardPlace";
import { CARD_ROOMS } from "../suppressionPlaces.constants";
import type { PublicCell } from "../makePublicCellsFromInput";
import type { Input } from "../MinimumCountMapSuppression.schema";
import type { ReactNode } from "react";

type Props = { cell: PublicCell; labels: Input["labels"] };

/**
 * What a public cell shows when no count is released. It stands from the first
 * frame on, in one piece, while the card around it still appears.
 */
export function PublicSign({
  cell: { index, status, value },
  labels,
}: Readonly<Props>): ReactNode {
  const { y, middle } = getCardPlace({ index, side: "public" });
  return status === "released" ? null : (
    <g
      data-public-sign={status}
      data-released-count={value}
      aria-label={labels[status]}
    >
      <CellSign
        {...{ status, x: middle, y: y + CARD_ROOMS.signY }}
        fit={{
          slotId: `cells.${index}.public.count`,
          fieldPath: ["cells", index, "count"],
        }}
      />
    </g>
  );
}
