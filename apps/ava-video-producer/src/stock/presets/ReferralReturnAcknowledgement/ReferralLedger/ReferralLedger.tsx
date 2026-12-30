import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getReferralLedgerColumns,
  REFERRAL_LEDGER_GROUPS,
} from "./getReferralLedgerColumns";
import { ReferralLedgerEntry } from "./ReferralLedgerEntry";
import { useLedgerTypes } from "./useLedgerTypes";
import type { ReferralState } from "../getReferralLaneStateFromFrame";
import type { Input } from "../ReferralReturnAcknowledgement.schema";
import type { ReactNode } from "react";

type Props = {
  copy: Input["copy"];
  /** The state of every lane on this frame. */
  states: readonly ReferralState[];
  accent: string;
};

const RULE_Y = 440.5;

/** Exclusive states with their total, and apart from them two fractions. */
export function ReferralLedger({
  copy,
  states,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const columns = getReferralLedgerColumns(states);
  const types = useLedgerTypes({ columns, copy });
  return (
    <g>
      {REFERRAL_LEDGER_GROUPS.map(({ name, left, right }) => {
        return (
          <g key={name} data-ledger-group={name}>
            <SteadyShape
              shape={{ kind: "path", d: `M${left} ${RULE_Y} H${right}` }}
              profile={tokens.sketch.shape}
              stroke={tokens.color.line}
              strokeWidth={Math.min(scales.stroke(tokens.stroke.hairline), 2)}
            />
          </g>
        );
      })}
      {columns.map((column) => {
        return (
          <ReferralLedgerEntry
            key={column.category}
            {...{ column, ...types }}
            label={copy[column.category]}
            accent={accent}
          />
        );
      })}
    </g>
  );
}
