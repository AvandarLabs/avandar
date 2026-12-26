import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { AtomicCell } from "./AtomicCell";
import { GroupingLedger } from "./GroupingLedger";
import { GroupingSeams } from "./GroupingSeams/GroupingSeams";
import { GroupingTotals } from "./GroupingTotals";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { ReactNode } from "react";
/** Explicit authored scene props. */
export type Props = GraphicProps & { input: Input };
/**
 * BoundaryRegroupingEffect renders the supplied quantities and explicit
 * timeline.
 */
export function BoundaryRegroupingEffect({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const records = input.cells.reduce((total, cell) => {
    return total + cell.records;
  }, 0);
  const population = input.cells.reduce((total, cell) => {
    return total + cell.population;
  }, 0);
  return (
    <g data-overall-records={records} data-overall-population={population}>
      <LabelSlots
        labels={[[input.copy.context, 60, 32, 840, 16, 2]]}
        fits={[{ slotId: "copy.context", fieldPath: ["copy", "context"] }]}
      />
      {input.cells.map((cell, index) => {
        return (
          <AtomicCell
            key={cell.id}
            cell={cell}
            index={index}
            showValues={input.showCellValues}
          />
        );
      })}
      <GroupingSeams input={input} frame={frame} accent={accent} />
      <GroupingLedger input={input} frame={frame} accent={accent} />
      <GroupingTotals input={input} records={records} population={population} />
    </g>
  );
}
