import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AttributionStampLabel } from "./AttributionStampLabel";
import type { ReactNode } from "react";

type Props = {
  eventId: string;
  accountLabel: string;
  accountIndex: number;
  index: number;
  x: number;
  y: number;
  color: string;
};
/** A ledger imprint's corner before the corner style scales it. */
const IMPRINT_CORNER = 5;
/** The permanent ledger imprint retains the recorded account label. */
export function RecordedStamp(props: Readonly<Props>): ReactNode {
  const { eventId, accountLabel, accountIndex, index, x, y, color } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = scales.corner(IMPRINT_CORNER);
  return (
    <g data-stamp-event={eventId} transform={`translate(${x} ${y})`}>
      <StockRect
        width={325}
        height={43}
        y={-9}
        rx={radius}
        fill={tokens.color.elevated}
        stroke={color}
      />
      <AttributionStampLabel
        canvasOffset={{ x, y }}
        text={accountLabel}
        x={10}
        y={7}
        width={305}
        fontSizePx={12}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
        slotId={`events.${index}.account`}
        fieldPath={["accounts", accountIndex, "label"]}
        localContainer={{
          left: 0,
          top: -9,
          width: 325,
          height: 43,
          radius,
          stroke: 0.5,
        }}
      />
    </g>
  );
}
