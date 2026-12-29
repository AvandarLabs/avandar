import { FitText } from "../../primitives/FitText/FitText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";
/** Inputs for AquiferOwnershipKey. */
type Props = {
  number: number;
  x: number;
  y: number;
  slotId: string;
  fieldPath: string[];
};
function _getKeyFit({
  x,
  y,
  radius,
  strokeWidth,
  slotId,
  fieldPath,
  isRough,
}: Readonly<
  Omit<Props, "number"> & {
    radius: number;
    strokeWidth: number;
    isRough: boolean;
  }
>): TextFitHint {
  return {
    slotId,
    fieldPath,
    container: {
      left: x - radius,
      top: y - radius,
      width: 2 * radius,
      height: 2 * radius,
      radius,
      stroke: strokeWidth / 2,
    },
    unsupportedGeometry: isRough ? "rough-shape" : undefined,
  };
}

/** A stable visible number connects a physical route to its budget entry. */
export function AquiferOwnershipKey({
  number,
  x,
  y,
  slotId,
  fieldPath,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = 10;
  const strokeWidth = scales.stroke(tokens.stroke.hairline);
  return (
    <>
      <SketchedShape
        shape={{ kind: "circle", cx: x, cy: y, r: radius }}
        profile={tokens.sketch.shape}
        data-ownership-key={number}
        fill={tokens.color.ground}
        stroke={tokens.color.inactive}
        strokeWidth={strokeWidth}
      />
      <FitText
        fit={_getKeyFit({
          x,
          y,
          radius,
          strokeWidth,
          slotId,
          fieldPath,
          isRough: Boolean(tokens.sketch.shape.roughness),
        })}
        text={String(number)}
        x={x}
        y={y + 4}
        width={18}
        fontSize={12}
        maxLines={1}
        anchor="middle"
        normalizeWhitespace
      />
    </>
  );
}
