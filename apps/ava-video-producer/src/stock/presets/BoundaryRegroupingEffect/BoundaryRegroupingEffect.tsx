import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { AtomicCells } from "./AtomicCells";
import { GroupingBorders } from "./GroupingBorders";
import { GRID } from "./groupingPlaces";
import { GroupingTables } from "./GroupingTables";
import { GroupingTotals } from "./GroupingTotals";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { ReactNode } from "react";
/** Explicit authored scene props. */
export type Props = GraphicProps & { input: Input };
/**
 * The same squares under two sets of zone borders. The values of the squares
 * and their total never change, but what each zone comes to does.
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
  const context = {
    text: input.copy.context,
    width: 840,
    maxLines: 2,
    y: 30,
    bottom: 62,
  };
  const contextType = useFittingType({ step: "md", rooms: [context] });
  return (
    <g data-overall-records={records} data-overall-population={population}>
      <RoomyLabel
        {...context}
        x={GRID.x}
        type={contextType}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      <AtomicCells input={input} />
      <GroupingBorders input={input} frame={frame} accent={accent} />
      <GroupingTables input={input} frame={frame} accent={accent} />
      <GroupingTotals input={input} records={records} population={population} />
    </g>
  );
}
