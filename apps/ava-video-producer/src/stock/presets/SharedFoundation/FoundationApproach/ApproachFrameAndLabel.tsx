import { FitText } from "../../../primitives/FitText/FitText";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { ApproachTrait } from "../ApproachTrait";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../SharedFoundation.schema";
import type { ReactNode } from "react";

type ParentProps = {
  frame: number;
  accent: string;
  approach: Input["approaches"][number];
  index: number;
  showTrait: boolean;
};

type Props = {
  frame: Readonly<ParentProps>["frame"];
  accent: Readonly<ParentProps>["accent"];
  approach: Readonly<ParentProps>["approach"];
  index: Readonly<ParentProps>["index"];
  showTrait: Readonly<ParentProps>["showTrait"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  x: number;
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

/** Renders the approach frame and label in authored paint order. */
export function ApproachFrameAndLabel(options: Readonly<Props>): ReactNode {
  const { x, scales, tokens, accent, index, frame, approach, showTrait } =
    options;
  const strokeWidth = scales.stroke(tokens.stroke.default);
  const box = { x, y: 180, width: 360, height: 190 };
  const bounds = _getApproachTextBounds({
    box,
    stroke: strokeWidth / 2,
    offsetY: options.offsetY,
  });
  return (
    <>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${x} ${box.y + box.height} V${box.y} H${x + box.width} V${box.y + box.height} Z`,
        }}
        profile={tokens.sketch.shape}
        stroke={index ? tokens.color.positive : accent}
        fill={tokens.color.surface}
        strokeWidth={strokeWidth}
      />
      <FitText
        text={approach.label}
        fit={{
          slotId: `approaches.${index}.label`,
          fieldPath: ["approaches", index, "label"],
          bounds,
        }}
        x={x + 180}
        y={220}
        width={320}
        fontSize={20}
        maxLines={3}
        anchor="middle"
        breakLongWords
        normalizeWhitespace
      />
      <ApproachTrait {...{ frame, approach, index, x, bounds, showTrait }} />
    </>
  );
}
