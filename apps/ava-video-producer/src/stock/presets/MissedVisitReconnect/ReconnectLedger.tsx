import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CheckedReconnectLabelText } from "./CheckedReconnectLabelText";
import { ReconnectLedgerAttemptTotal } from "./ReconnectLedgerAttemptTotal/ReconnectLedgerAttemptTotal";
import { ReconnectOutcomes } from "./ReconnectOutcomes";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./MissedVisitReconnect.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Unique people, attempts and exclusive outcomes retain separate totals. */
export function ReconnectLedger({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const numAttempts = input.cases.reduce((sum, item) => {
    return sum + item.attempts;
  }, 0);
  return (
    <g
      opacity={motion.ramp(frame, 115, motion.scale(10), motion.reveal.easing)}
    >
      <ReconnectOutcomes input={input} />
      <SceneLabel
        slotId="copy.group"
        text={input.copy.group}
        x={32}
        y={562}
        width={400}
        lines={3}
      />
      <CheckedReconnectLabelText
        slotId="ledger.groupTotal"
        dataGroupTotal={input.cases.length}
        x={440}
        y={562}
      >
        {input.cases.length}
      </CheckedReconnectLabelText>
      <ReconnectLedgerAttemptTotal input={input} numAttempts={numAttempts} />
    </g>
  );
}
