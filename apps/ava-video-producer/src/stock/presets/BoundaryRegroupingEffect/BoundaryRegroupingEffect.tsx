import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AtomicCell } from "./AtomicCell";
import { getBoundaryRegroupingTextSlots } from "./getBoundaryRegroupingTextSlots/getBoundaryRegroupingTextSlots";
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
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getBoundaryRegroupingTextSlots({ input, theme });
  const records = input.cells.reduce((total, cell) => {
    return total + cell.records;
  }, 0);
  const population = input.cells.reduce((total, cell) => {
    return total + cell.population;
  }, 0);
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g data-overall-records={records} data-overall-population={population}>
        <CheckedLabels slots={slots} ids={["copy.context"]} />
        {input.cells.map((cell, index) => {
          return (
            <AtomicCell
              key={cell.id}
              cell={cell}
              index={index}
              showValues={input.showCellValues}
              slots={slots}
            />
          );
        })}
        <GroupingSeams input={input} frame={frame} accent={accent} />
        <GroupingLedger
          input={input}
          frame={frame}
          accent={accent}
          slots={slots}
        />
        <GroupingTotals input={input} slots={slots} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
