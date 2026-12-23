import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ApproachName } from "../ApproachName";
import { ApproachTrait } from "../ApproachTrait";
import { CARD, getCardX } from "../foundationGeometry";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SharedFoundation.schema";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  approach: Input["approaches"][number];
  index: number;
  traitOpacity: number;
  offsetY: number;
};

/** Brings the canvas into the moving approach's local coordinates. */
function _getApproachTextBounds({
  box,
  stroke,
  offsetY,
}: Readonly<{
  box: StockTextRectangle;
  stroke: number;
  offsetY: number;
}>): StockTextRectangle {
  return getIntersectedStockBounds(
    {
      x: box.x + stroke,
      y: box.y + stroke,
      width: box.width - stroke * 2,
      height: box.height - stroke * 2,
    },
    { ...STOCK_TEXT_CANVAS, y: STOCK_TEXT_CANVAS.y - offsetY },
  );
}

/** One card: its border, then the approach's name and its trait. */
export function ApproachFrameAndLabel({
  accent,
  approach,
  index,
  traitOpacity,
  offsetY,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = scales.stroke(tokens.stroke.default);
  const box = { ...CARD, x: getCardX(index) };
  const bounds = _getApproachTextBounds({
    box,
    stroke: strokeWidth / 2,
    offsetY,
  });
  return (
    <>
      <SteadyShape
        shape={{ kind: "rect", ...box }}
        profile={tokens.sketch.shape}
        stroke={index ? tokens.color.positive : accent}
        fill={tokens.color.surface}
        strokeWidth={strokeWidth}
      />
      <ApproachName {...{ approach, index, bounds }} />
      <ApproachTrait {...{ approach, index, bounds }} opacity={traitOpacity} />
    </>
  );
}
