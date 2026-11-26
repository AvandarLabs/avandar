import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CustodyLegendEntry } from "./CustodyLegendEntry";
import { CustodyLegendLedger } from "./CustodyLegendLedger/CustodyLegendLedger";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ColdChainCustody.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/** Monitoring, receipt and seal counts remain separately interpretable. */
export function CustodyLegend({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g opacity={motion.reveal(frame, 30)}>
      {[0, 1, 2].flatMap((column) => {
        return Array.from({ length: column === 1 ? 2 : 3 }, (_, row) => {
          return (
            <CustodyLegendEntry
              key={`${column}-${row}`}
              input={input}
              frame={frame}
              accent={accent}
              column={column}
              row={row}
            />
          );
        });
      })}
      <CustodyLegendLedger
        input={input}
        motion={motion}
        frame={frame}
        tokens={tokens}
      />
      <g
        data-physical-receipt={input.crates.length}
        opacity={motion.ramp(frame, 116, motion.scale(10))}
      >
        <SceneLabel slotId="copy.arrival" />
      </g>
    </g>
  );
}
