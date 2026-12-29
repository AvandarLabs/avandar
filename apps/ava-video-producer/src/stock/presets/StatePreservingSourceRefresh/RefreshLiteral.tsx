import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  color?: string;
  fit: Required<Pick<TextFitHint, "slotId" | "fieldPath">> &
    Pick<TextFitHint, "container" | "bounds">;
};

/** The largest letters that ten of them have room for in the rail. */
const MOST_SIZE = 12;

/**
 * Exact data including visible whitespace, measured at its painted baseline.
 * It is set at the theme's data size, as far as the rail has room for it.
 */
export function RefreshLiteral({
  value,
  x,
  y,
  color,
  fit,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const { slotId, fieldPath, container, bounds } = fit;
  const themed = getLiteralDataTextSlot({
    theme,
    item: "state-preserving-source-refresh",
    slotId,
    fieldPath,
    text: value,
    x,
    y,
    width: bounds?.width ?? STOCK_TEXT_CANVAS.width,
    availableBounds: bounds,
  });
  const fontSize = Math.min(themed.fontSize, MOST_SIZE);
  const slot = { ...themed, fontSize, role: { ...themed.role, fontSize } };
  const measured = measureSlotForPaint({
    collector,
    slot: container ? withContainer({ slot, container }) : slot,
  });
  const scale = fontSize / themed.fontSize;
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
   * Classic paints exact data at the theme's own size, whatever was measured,
   * so its rows are scaled. Measured fonts are painted as measured. */
  return measured?.profile === "classic" && scale < 1 ? (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <PaintedLiteralDataText
        fitted={measured}
        position={{ x: 0, y: 0 }}
        color={color}
      />
    </g>
  ) : (
    <PaintedLiteralDataText fitted={measured} color={color} />
  );
}
