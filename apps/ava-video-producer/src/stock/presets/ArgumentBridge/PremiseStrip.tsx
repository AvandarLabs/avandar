import { FitText } from "../../primitives/FitText/FitText";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./ArgumentBridge.schema";
import type { ReactNode } from "react";
/** Inputs for PremiseStrip. */
type Props = {
  premise: Input["premises"][number];
  index: number;
  x: number;
  center: number;
  slotWidth: number;
};

type StripRectangle = {
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
};

function _getPremiseFit({
  strip,
  index,
  isRough,
}: Readonly<{
  strip: StripRectangle;
  index: number;
  isRough: boolean;
}>): TextFitHint {
  return {
    slotId: `premises.${index}.text`,
    fieldPath: ["premises", index, "text"],
    container: {
      left: strip.x,
      top: strip.y,
      width: strip.width,
      height: strip.height,
      radius: strip.rx,
      stroke: 0.5,
    },
    unsupportedGeometry: isRough ? "rough-shape" : undefined,
  };
}

/** A fixed-size strip keeps the complete premise readable below the deck. */
export function PremiseStrip({
  premise,
  index,
  x,
  center,
  slotWidth,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strip = {
    x: x + 4,
    y: 410,
    width: slotWidth - 8,
    height: 142,
    rx: scales.corner(tokens.corner.cell),
  };
  return (
    <>
      <StockRect
        {...strip}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <FitText
        fit={_getPremiseFit({
          strip,
          index,
          isRough: Boolean(tokens.sketch.box.roughness),
        })}
        text={premise.text}
        x={center}
        y={446}
        width={slotWidth - 16}
        fontSize={14}
        maxLines={4}
        anchor="middle"
        breakLongWords
        normalizeWhitespace
      />
    </>
  );
}
