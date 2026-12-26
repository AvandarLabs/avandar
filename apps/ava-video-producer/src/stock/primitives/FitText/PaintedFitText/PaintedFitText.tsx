import { ClassicFitText } from "../ClassicFitText";
import { GenericFitText } from "../GenericFitText";
import type {
  PaintedTextPosition,
  StockTextLayout,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  /** The layout `measureSlotForPaint` returned. Undefined paints nothing. */
  fitted: StockTextLayout | undefined;
  /** Local coordinates, when an SVG group supplies part of the pose. */
  position?: PaintedTextPosition;
  /** The text role's colour by default. */
  color?: string;
};

/**
 * Paints a wrapped label the caller has already measured, in the markup its
 * font profile needs. Use it when a label measures its own text, for example
 * one checked where it lands on the canvas but drawn in a moving group's
 * coordinates. A label `FitText` can measure itself uses `FitText`.
 */
export function PaintedFitText({
  fitted,
  position,
  color,
}: Readonly<Props>): ReactNode {
  if (!fitted) {
    return null;
  }
  const slot = {
    ...fitted.slot,
    x: position?.x ?? fitted.slot.x,
    y: position?.y ?? fitted.slot.y,
  };
  const fill = color ?? slot.role.color;
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={{ ...fitted, slot }} color={fill} />
  ) : (
    <GenericFitText
      fitted={{ ...fitted, slot }}
      color={fill}
      slotId={slot.slotId}
    />
  );
}
