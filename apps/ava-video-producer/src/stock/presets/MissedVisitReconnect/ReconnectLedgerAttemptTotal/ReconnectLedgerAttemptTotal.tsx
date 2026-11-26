import { CheckedReconnectLabelText } from "../CheckedReconnectLabelText";
import { SceneLabel } from "../SceneLabel";
import type { Input } from "../MissedVisitReconnect.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  numAttempts: number;
};

/** Renders the attempt total with authored geometry. */
export function ReconnectLedgerAttemptTotal({
  input,
  numAttempts,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.showAttemptCount ? (
        <g>
          <SceneLabel
            slotId="copy.attempts"
            text={input.copy.attempts}
            x={510}
            y={562}
            width={360}
            lines={3}
          />
          <CheckedReconnectLabelText
            slotId="ledger.attemptTotal"
            dataAttemptTotal={numAttempts}
            x={900}
            y={562}
          >
            {numAttempts}
          </CheckedReconnectLabelText>
        </g>
      ) : undefined}
    </>
  );
}
