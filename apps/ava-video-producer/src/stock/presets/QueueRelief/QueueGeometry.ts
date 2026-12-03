import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
/**
 * Keeps token and bay geometry identical for getQueueTextSlots, QueueItem,
 * QueueItemLabel and ServiceSlot.
 */
export const QueueGeometry = {
  item: { width: 220, height: 44, radius: 5 },
  itemLabel: { x: 20, y: 18, width: 192, fontSize: 14 as const, maxLines: 2 },
  bay: (index: number): StockTextRectangle => {
    return { x: 344, y: 154 + index * 100, width: 272, height: 90 };
  },
};
