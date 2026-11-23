import type {
  WrappedTextSlot,
  StockTextRectangle,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

type LabelGeometry = Pick<WrappedTextSlot, "x" | "y" | "width" | "maxLines"> &
  Readonly<{ fontSize: 20 }>;
/**
 * Keeps comparison geometry identical for getContrastTextSlots,
 * AlternativePanel, useContrastRowPresentation and ContrastRow.
 */
export const ContrastGeometry = {
  rowRise: 10,
  panel(index: number): StockTextRectangle {
    return { x: 48 + index * 512, y: 146, width: 352, height: 408 };
  },
  alternative(index: number): LabelGeometry {
    return {
      x: 224 + index * 512,
      y: 178,
      width: 312,
      fontSize: 20 as const,
      maxLines: 3,
    };
  },
  row(index: number): number {
    return 274 + index * 100;
  },
};
