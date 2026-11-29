import type {
  WrappedTextSlot,
  StockTextRectangle,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

type LabelGeometry = Pick<WrappedTextSlot, "x" | "y" | "width" | "maxLines"> &
  Readonly<{ fontSize: 14 }>;
/**
 * Keeps fixed label geometry identical for getBackoffTextSlots,
 * OperationHeading, BackoffWait and BackoffLabel.
 */
export const BackoffGeometry = {
  operation: { x: 40, y: 72, width: 880, maxLines: 2, fontSize: 24 as const },
  slot: (index: number): StockTextRectangle => {
    return { x: 40 + index * 220, y: 416, width: 190, height: 140 };
  },
  wait: (index: number): LabelGeometry => {
    return {
      x: 40 + index * 290,
      y: 160,
      width: 250,
      maxLines: 2,
      fontSize: 14 as const,
    };
  },
  label: (index: number, y: number): LabelGeometry => {
    return {
      x: 48 + index * 220,
      y,
      width: 174,
      fontSize: 14 as const,
      maxLines: 3,
    };
  },
};
