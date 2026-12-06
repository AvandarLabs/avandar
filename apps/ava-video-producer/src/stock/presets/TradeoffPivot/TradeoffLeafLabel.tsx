import { FitText } from "../../primitives/FitText/FitText";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

/** The shared label and leaf transform at the current frame. */
export type TradeoffLeafPose = {
  angle: number;
  scaleX: number;
  container: TextFitContainer;
};

type Props = Omit<ComponentProps<typeof FitText>, "fit"> & {
  pose: TradeoffLeafPose;
  fieldPath: NonNullable<TextFitHint["fieldPath"]>;
};

function _isInsideCanvas(
  left: number,
  top: number,
  right: number,
  bottom: number,
  { angle, scaleX }: Readonly<TradeoffLeafPose>,
): boolean {
  const radians = (angle * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return [left, right].every((x) => {
    return [top, bottom].every((y) => {
      const relativeX = (x - 480) * scaleX;
      const relativeY = y - 170;
      const canvasX = 480 + cosine * relativeX - sine * relativeY;
      const canvasY = 170 + sine * relativeX + cosine * relativeY;
      return canvasX >= 0 && canvasX <= 960 && canvasY >= 0 && canvasY <= 600;
    });
  });
}

/** Checks a label within its leaf and at the leaf's current canvas pose. */
export function TradeoffLeafLabel({
  pose,
  fieldPath,
  ...label
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { container } = pose;
  const slotId = fieldPath.join(".");
  const fit = { slotId, fieldPath, container };
  const { left, top, width, height } = container;
  const painted = _isInsideCanvas(left, top, left + width, top + height, pose)
    ? undefined
    : getStockTextPaint(
        getWrappedSlotFromHint({
          ...label,
          role,
          item: "tradeoff-pivot",
          tokenPath: "text.graphic.data",
          normalizeWhitespace: true,
          breakLongWords: true,
          hint: fit,
        }),
      );
  const outside =
    painted &&
    !_isInsideCanvas(
      painted.xMin,
      painted.yMin,
      painted.xMax,
      painted.yMax,
      pose,
    );
  return (
    <FitText
      {...label}
      breakLongWords
      normalizeWhitespace
      fit={{
        ...fit,
        unsupportedGeometry: outside ? "scale-arrive" : undefined,
      }}
    />
  );
}
