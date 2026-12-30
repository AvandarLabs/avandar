import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  /** The style the lines of its cell were measured in. */
  role: ResolvedTypeStyle;
  color?: string;
  fit?: Required<Pick<TextFitHint, "slotId" | "fieldPath">> &
    Pick<TextFitHint, "bounds">;
};

/** Measures exact data including visible whitespace at its painted baseline. */
export function GridLiteralLine({
  value,
  x,
  y,
  role,
  color,
  fit,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  if (!fit) {
    return <LiteralDataText {...{ value, x, y, color }} />;
  }
  const { slotId, fieldPath, bounds } = fit;
  const themed = getLiteralDataTextSlot({
    theme,
    item: "pdf-grid-reconstruction",
    slotId,
    fieldPath,
    text: value,
    x,
    y,
    width: bounds?.width ?? STOCK_TEXT_CANVAS.width,
    availableBounds: bounds,
  });
  const { fontSize } = role;
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...themed, fontSize, role },
  });
  const scale = fontSize / themed.fontSize;
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
   * Classic paints exact data at the theme's own size, whatever was measured,
   * so its lines are scaled. Measured fonts are painted as measured. */
  return fitted?.profile === "classic" && scale < 1 ? (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <PaintedLiteralDataText
        {...{ fitted, color }}
        position={{ x: 0, y: 0 }}
      />
    </g>
  ) : (
    <PaintedLiteralDataText {...{ fitted, color }} />
  );
}
