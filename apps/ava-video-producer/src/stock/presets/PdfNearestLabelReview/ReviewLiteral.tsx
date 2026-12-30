import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { Box, Point } from "./reviewLayout.constants";
import type { ReactNode } from "react";

type Props = Point & {
  value: string;
  fontSize: FitTextSize;
  slotId: string;
  /** What it must stay inside. */
  bounds: Box;
};

/** The figure exactly as it was supplied, with marks for its blanks. */
export function ReviewLiteral({
  value,
  x,
  y,
  fontSize,
  slotId,
  bounds,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const color = useCardInk("surface");
  const themed = getLiteralDataTextSlot({
    ...{ theme, slotId, x, y, text: value },
    item: "pdf-nearest-label-review",
    fieldPath: ["figure", "text"],
    width: bounds.width,
    availableBounds: bounds,
  });
  const fitted = measureSlotForPaint({
    collector,
    slot: { ...themed, fontSize, role: { ...themed.role, fontSize } },
  });
  const scale = fontSize / themed.fontSize;
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
   * Classic paints exact data at the theme's own size, whatever was measured,
   * so it is scaled. Measured fonts are painted as measured. */
  return fitted?.profile === "classic" ? (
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
