import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EvolutionRow } from "./EvolutionRow";
import { EVOLUTION_TABLE } from "./EvolutionTableGeometry.constants";
import type { Input } from "./SchemaColumnEvolution.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  x: number;
  accent: string;
  expansion: number;
};
/** One supplied later row seats in the retained table. */
export function LaterEvolutionRow({
  input,
  frame,
  x,
  accent,
  expansion,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return frame >= 93 ? (
    <g
      opacity={motion.ramp(frame, 93, motion.scale(20))}
      transform={`translate(0 ${Motion.mix({
        t: motion.ramp(frame, 93, motion.scale(39), motion.travel.easing),
        from: EVOLUTION_TABLE.laterRowEntryOffset,
        to: 0,
      })})`}
    >
      <EvolutionRow
        record={input.laterRecord}
        recordPath={["laterRecord"]}
        x={x}
        y={
          EVOLUTION_TABLE.firstRowTop +
          input.earlierRecords.length * EVOLUTION_TABLE.rowPitch
        }
        accent={accent}
        expansion={expansion}
        missingLabel={input.fields.missingLabel}
        missingOpacity={1}
      />
    </g>
  ) : null;
}
