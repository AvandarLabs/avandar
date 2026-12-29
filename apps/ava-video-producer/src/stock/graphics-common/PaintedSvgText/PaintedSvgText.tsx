import { GenericText } from "../GenericText";
import type {
  PaintedTextPosition,
  StockTextLayout,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ComponentProps, ReactElement, ReactNode, SVGProps } from "react";

type Props = Pick<
  ComponentProps<typeof GenericText>,
  "fill" | "dataAttributes" | "ariaLabel" | "opacity" | "xmlSpace"
> & {
  /** The layout `measureSlotForPaint` returned. Undefined paints nothing. */
  fitted: StockTextLayout | undefined;
  /** Local coordinates, when an SVG group supplies part of the pose. */
  position?: PaintedTextPosition;
  /** The authored text element, painted unchanged under Classic. */
  children: ReactElement<SVGProps<SVGTextElement>>;
};

/**
 * Paints one measured line of native SVG text. Classic paints the authored
 * element exactly as written. Curated roles paint the measured run, which
 * takes its colour and attributes from the props alone, because they can
 * differ from the authored element's. Use it when a label measures its own
 * text, for example a count inside a badge. A native element that measures
 * its own slot uses `MeasuredSvgText`.
 */
export function PaintedSvgText({
  fitted,
  position,
  children,
  ...presentation
}: Readonly<Props>): ReactNode {
  if (!fitted || fitted.profile === "classic") {
    return fitted ? children : null;
  }
  const { x, y, anchor = "start", role, slotId, text } = fitted.slot;
  return (
    <GenericText
      x={position?.x ?? x}
      y={position?.y ?? y}
      anchor={anchor}
      role={role}
      slotId={slotId}
      {...presentation}
      style={fitted.style}
      run={fitted.layout.lines[0]?.run}
    >
      {text}
    </GenericText>
  );
}
