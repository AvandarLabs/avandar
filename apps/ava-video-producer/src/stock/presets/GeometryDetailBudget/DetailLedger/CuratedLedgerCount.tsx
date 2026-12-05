import { GenericText } from "../../../graphics-common/GenericText";
import type {
  SingleLineTextSlot,
  StockTextLayout,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  fitted: StockTextLayout & { profile: "generic" };
};

/** Paints the measured curated count for LedgerCount. */
export function CuratedLedgerCount({
  slot,
  fitted,
}: Readonly<Props>): ReactNode {
  return (
    <GenericText
      x={slot.x}
      y={slot.y}
      anchor="end"
      role={slot.role}
      style={fitted.style}
      run={fitted.layout.lines[0]?.run}
      slotId={slot.slotId}
    >
      {slot.text}
    </GenericText>
  );
}
