import { FitText } from "../../../primitives/FitText/FitText";
import { StockRect } from "../../../primitives/StockRect";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ContrastGeometry } from "../ContrastGeometry";
import { type Props as ContrastAlternativeSharedProps } from "./ContrastAlternativeShared.types";
import type { ReactNode } from "react";

type Props = Omit<ContrastAlternativeSharedProps, "frame">;

/** One alternative's panel with its label at a fixed size. */
export function AlternativePanel({
  alternative,
  index,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const panel = {
    ...ContrastGeometry.panel(index),
    rx: scales.corner(tokens.corner.panel),
  };
  const label = {
    text: alternative.label,
    ...ContrastGeometry.alternative(index),
    slotContext: useStockWrappedTextSlot(`alternatives.${index}.label`),
  };
  return (
    <>
      <StockRect
        {...panel}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <g aria-label={alternative.label}>
        <FitText
          {...label}
          breakLongWords
          normalizeWhitespace
          anchor="middle"
          color={index ? tokens.color.positive : accent}
        />
      </g>
    </>
  );
}
