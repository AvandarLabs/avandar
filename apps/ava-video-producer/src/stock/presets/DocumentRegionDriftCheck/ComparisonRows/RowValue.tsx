import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { PaintedLiteralDataText } from "../../../primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CELL_PADDING, getCellBox, VALUE_Y } from "./comparisonRows.constants";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../DocumentRegionDriftCheck.schema";
import type { RowName, Side } from "../driftLayout.constants";
import type { ReactNode } from "react";

type Props = { input: Input; row: RowName; side: Side; fontSize: FitTextSize };

/** A header or a fingerprint exactly as supplied, with marks for blanks. */
export function RowValue({
  input,
  row,
  side,
  fontSize,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const theme = GraphicThemeHooks.useGraphicTheme();
  const color = useCardInk("surface");
  const cell = getCellBox({ row, side });
  const [x, y] = [cell.x + CELL_PADDING, cell.y + VALUE_Y];
  const themed = getLiteralDataTextSlot({
    ...{ theme, x, y, text: input[side][row] },
    item: "document-region-drift-check",
    slotId: `${side}.${row}`,
    fieldPath: [side, row],
    width: cell.width - CELL_PADDING,
    availableBounds: cell,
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
