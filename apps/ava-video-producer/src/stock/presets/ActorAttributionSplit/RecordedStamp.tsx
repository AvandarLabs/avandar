import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AttributionGeometry } from "./AttributionGeometry";
import { useAttributionTextSlots } from "./AttributionTextSlotsContext";
import type { ReactNode } from "react";

type Props = {
  index: number;
  eventId: string;
  accountLabel: string;
  x: number;
  y: number;
  color: string;
};
/** A ledger imprint's corner before the corner style scales it. */
const IMPRINT_CORNER = 5;
/** The permanent ledger imprint retains the recorded account label. */
export function RecordedStamp({
  eventId,
  index,
  x,
  y,
  color,
}: Readonly<Props>): ReactNode {
  const slots = useAttributionTextSlots();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-stamp-event={eventId} transform={`translate(${x} ${y})`}>
      <StockRect
        width={AttributionGeometry.imprint.width}
        height={AttributionGeometry.imprint.height}
        y={AttributionGeometry.imprint.y}
        rx={scales.corner(IMPRINT_CORNER)}
        fill={tokens.color.elevated}
        stroke={color}
      />
      <CheckedLabels slots={slots} ids={[`events.${index}.account`]} />
    </g>
  );
}
