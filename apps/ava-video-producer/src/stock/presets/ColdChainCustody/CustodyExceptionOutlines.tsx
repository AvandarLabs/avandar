import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CustodyShape } from "./CustodyShape";
import { FACT_OFFSETS } from "./getCustodyLayoutFromInput";
import { getExceptionRunsFromCheckpoint } from "./getExceptionRunsFromCheckpoint";
import { useCustodyLine } from "./useCustodyLine";
import type { Input } from "./ColdChainCustody.schema";
import type { ReactNode } from "react";

type Props = {
  checkpoint: Input["crates"][number]["checkpoints"][number];
  showMonitoring: boolean;
  opacity: number;
};

/** From the middle of a mark to the outline around it. */
const REACH = { x: 10, y: 8.5 };

/**
 * Outlines around the facts of one stop that are still open. All stops of all
 * containers show theirs at the same time, for a short while.
 */
export function CustodyExceptionOutlines({
  checkpoint,
  showMonitoring,
  opacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const line = useCustodyLine("exception");
  const runs = getExceptionRunsFromCheckpoint({ checkpoint, showMonitoring });
  return runs.map((run) => {
    const left = FACT_OFFSETS[run[0]] - REACH.x;
    const right = FACT_OFFSETS[run[run.length - 1]] + REACH.x;
    return (
      <g key={run[0]} data-exceptions={run.join(",")} opacity={opacity}>
        <CustodyShape
          shape={{
            kind: "rect",
            x: left,
            y: -REACH.y,
            width: right - left,
            height: 2 * REACH.y,
          }}
          corner={Math.min(REACH.y / 2, scales.corner(tokens.corner.chip))}
          fill="none"
          stroke={tokens.color.highlight}
          strokeWidth={line}
        />
      </g>
    );
  });
}
