import type {
  WrappedTextSlot,
  StockTextRectangle,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

type LabelGeometry = Pick<WrappedTextSlot, "x" | "y" | "width" | "maxLines"> &
  Readonly<{ fontSize: 18 }>;
/**
 * Keeps panels and point baselines identical for getTradeoffTextSlots,
 * useTradeoffLeafPresentation and TradeoffPoints.
 */
export const TradeoffGeometry = {
  panel: (side: "gain" | "concession"): StockTextRectangle => {
    return { x: side === "gain" ? 54 : 498, y: 170, width: 408, height: 328 };
  },
  point: (x: number, index: number): LabelGeometry => {
    return {
      x: x + 46,
      y: 278 + index * 72,
      width: 336,
      fontSize: 18 as const,
      maxLines: 3,
    };
  },
};
