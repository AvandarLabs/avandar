import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PlannerPlaces } from "./plannerPlaces";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";

/** The board and its cells. The lane is the free strip over them. */
export function PlannerGrid({ input }: Readonly<{ input: Input }>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <SteadyRect
        x={34}
        y={80}
        width={896}
        height={457}
        rx={scales.corner(corner.panel)}
        fill={color.surface}
        stroke={color.line}
      />
      {input.days.flatMap((day, column) => {
        return input.timeBands.map((band, row) => {
          return (
            <SteadyRect
              key={JSON.stringify([day.id, band.id])}
              data-planner-cell={`${column},${row}`}
              {...PlannerPlaces.getCellBox({
                calendar: input,
                cell: { column, row },
              })}
              fill="none"
              stroke={color.line}
            />
          );
        });
      })}
    </g>
  );
}
