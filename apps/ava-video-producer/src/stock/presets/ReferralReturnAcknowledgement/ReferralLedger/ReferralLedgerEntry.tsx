import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { ReferralStateMarker } from "../ReferralLane/ReferralStateMarker";
import { LEDGER_MARKER, REFERRAL_ROOMS } from "../referralRooms.constants";
import { ReferralLedgerValue } from "./ReferralLedgerValue";
import type { ThemedType } from "../useThemedType";
import type { ReferralLedgerColumn } from "./getReferralLedgerColumns";
import type { ReactNode } from "react";

type Props = {
  column: ReferralLedgerColumn;
  label: string;
  accent: string;
  /** The sizes that every column has room for. */
  labelType: ThemedType;
  valueType: ThemedType;
};

/** One quantity of `ReferralLedger`, keyed by its mark if it counts a state. */
export function ReferralLedgerEntry({
  column: { category, state, value, x, width, envelopeTexts },
  label,
  accent,
  labelType,
  valueType,
}: Readonly<Props>): ReactNode {
  const markerWidth = state ? LEDGER_MARKER.width : 0;
  return (
    <g data-referral-category={category} data-quantity={value}>
      {state ? (
        <ReferralStateMarker
          state={state}
          x={x + LEDGER_MARKER.radius}
          y={REFERRAL_ROOMS.value.y - LEDGER_MARKER.rise}
          accent={accent}
        />
      ) : undefined}
      <ReferralLedgerValue
        state={category}
        value={value}
        x={x + markerWidth}
        y={REFERRAL_ROOMS.value.y + valueType.drop}
        fontSize={valueType.fontSize}
        width={width - markerWidth}
        envelopeTexts={envelopeTexts}
      />
      <LabelInRoom
        {...REFERRAL_ROOMS.label}
        y={REFERRAL_ROOMS.label.y + labelType.drop}
        fontSize={labelType.fontSize}
        text={label}
        fit={{
          slotId: `ledger.${category}.label`,
          fieldPath: ["copy", category],
        }}
        x={x}
        width={width}
      />
    </g>
  );
}
