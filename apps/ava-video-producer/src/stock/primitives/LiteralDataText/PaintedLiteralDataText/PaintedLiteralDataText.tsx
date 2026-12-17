import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassicLiteralDataText } from "../ClassicLiteralDataText";
import { GenericLiteralDataText } from "../GenericLiteralDataText";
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
 * Paints exact data the caller has already measured, whitespace marks
 * included, in the markup its font profile needs. Use it when a label measures
 * its own value, for example to keep it inside a moving row. A value
 * `LiteralDataText` can measure itself uses `LiteralDataText`.
 */
export function PaintedLiteralDataText({
  fitted,
  position,
  color,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (!fitted) {
    return null;
  }
  const { text: value, role, slotId, x, y } = fitted.slot;
  const placed = {
    value,
    x: position?.x ?? x,
    y: position?.y ?? y,
    color,
  };
  // Reading the highlight colour reports it as used by this graphic. Classic
  // uses it only to draw a whitespace mark, so it is read for curated text
  // alone and the Classic painter reads its own.
  return fitted.profile === "classic" ? (
    <ClassicLiteralDataText {...placed} />
  ) : (
    <GenericLiteralDataText
      {...placed}
      role={role}
      slotId={slotId}
      highlight={tokens.color.highlight}
      style={fitted.style}
      run={fitted.layout.lines[0]?.run}
    />
  );
}
