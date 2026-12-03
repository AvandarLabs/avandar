import type {
  WrappedTextSlot,
  StockTextRectangle,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

type LabelGeometry = Pick<WrappedTextSlot, "x" | "y" | "width" | "maxLines"> &
  Readonly<{ fontSize: 20 }>;
/**
 * Keeps comparison geometry identical for getContrastTextSlots,
 * AlternativePanel, useContrastRowPresentation, ContrastRow, ContrastBand and
 * ContrastHeading.
 */
export const ContrastGeometry = {
  rowRise: 10,
  rowAt: 36,
  rowStagger: 12,
  captionAt: 108,
  /** Gives ContrastBand and getContrastTextSlots the same authored line. */
  underline: ({
    y,
  }: Readonly<{ y: number }>): Readonly<{
    kind: "line";
    x1: number;
    x2: number;
    y1: number;
    y2: number;
  }> => {
    return { kind: "line", x1: 80, x2: 880, y1: y + 70, y2: y + 70 };
  },
  panel: (index: number): StockTextRectangle => {
    return { x: 48 + index * 512, y: 146, width: 352, height: 408 };
  },
  alternative: (index: number): LabelGeometry => {
    return {
      x: 224 + index * 512,
      y: 178,
      width: 312,
      fontSize: 20 as const,
      maxLines: 3,
    };
  },
  row: (index: number): number => {
    return 274 + index * 100;
  },
};
