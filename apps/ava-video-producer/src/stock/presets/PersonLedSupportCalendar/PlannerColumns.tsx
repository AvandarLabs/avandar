import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PlannerCheckedLabel } from "./PlannerCheckedLabel";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/** Day headings remain outside the participant's handling corridor. */
export function PlannerColumns({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {input.days.map((day, column) => {
        return (
          <g key={day.id}>
            <g>
              <PlannerCheckedLabel slotId={`days.${column}.label`} />
            </g>
            {input.timeBands.map((band, row) => {
              return (
                <StockRect
                  key={band.id}
                  data-planner-cell={`${column},${row}`}
                  x={240 + (column * 540) / input.days.length}
                  y={214 + (row * 228) / input.timeBands.length}
                  width={540 / input.days.length}
                  height={228 / input.timeBands.length}
                  fill="none"
                  stroke={tokens.color.line}
                />
              );
            })}
          </g>
        );
      })}
    </g>
  );
}
