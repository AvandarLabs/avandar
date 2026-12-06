import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReconnectOutcomeLabels } from "./ReconnectOutcomeLabels";
import { ReconnectOutcomeMark } from "./ReconnectOutcomeMark";
import type { Input } from "./MissedVisitReconnect.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
const OUTCOMES: readonly ["unreached", "contacted", "booked", "attended"] = [
  "unreached",
  "contacted",
  "booked",
  "attended",
] as const;
/** Exclusive outcomes are counted against the original missed-visit group. */
export function ReconnectOutcomes({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {input.showOutcomeLedger
        ? OUTCOMES.map((outcome, index) => {
            return (
              <g key={outcome} data-outcome-count={outcome}>
                <ReconnectOutcomeMark
                  outcome={outcome}
                  x={30 + index * 230}
                  y={480}
                  frame={150}
                  accent={tokens.color.text}
                />
                <ReconnectOutcomeLabels {...{ input, outcome, index }} />
              </g>
            );
          })
        : undefined}
    </g>
  );
}
