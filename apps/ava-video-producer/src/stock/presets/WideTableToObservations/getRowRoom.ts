import { STAGE } from "./observationLayout/observationLayout.constants";
import type {
  ObservationLayout,
  Room,
} from "./observationLayout/observationLayout.types";

/** The card of one row of the result, by its place among the rows. */
export function getRowRoom({
  layout: { result },
  rowIndex,
}: Readonly<{ layout: ObservationLayout; rowIndex: number }>): Room {
  const top = result.head.bottom + rowIndex * result.rowHeight;
  return {
    x: STAGE.left,
    width: STAGE.right - STAGE.left,
    top,
    bottom: top + result.rowHeight,
  };
}
