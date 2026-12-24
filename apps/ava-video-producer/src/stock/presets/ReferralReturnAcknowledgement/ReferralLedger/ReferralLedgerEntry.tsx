import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { ReferralStateMarker } from "../ReferralLane/ReferralStateMarker";
import { ReferralLedgerValue } from "./ReferralLedgerValue";
import type { ReferralLedgerColumn } from "./getReferralLedgerColumns";
import type { ReactNode } from "react";

type Props = { column: ReferralLedgerColumn; label: string; accent: string };

const VALUE_Y = 458;
const MARKER = { radius: 7, width: 20 };
const LABEL = { y: 480, bottom: 594, fontSize: 12, maxLines: 7 } as const;

/** One quantity of `ReferralLedger`, keyed by its mark if it counts a state. */
export function ReferralLedgerEntry({
  column: { category, state, value, x, width, envelopeTexts },
  label,
  accent,
}: Readonly<Props>): ReactNode {
  const markerWidth = state ? MARKER.width : 0;
  return (
    <g data-referral-category={category} data-quantity={value}>
      {state ? (
        <ReferralStateMarker
          state={state}
          x={x + MARKER.radius}
          y={VALUE_Y - 6.5}
          accent={accent}
        />
      ) : undefined}
      <ReferralLedgerValue
        state={category}
        value={value}
        x={x + markerWidth}
        y={VALUE_Y}
        width={width - markerWidth}
        envelopeTexts={envelopeTexts}
      />
      <LabelInRoom
        {...LABEL}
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
