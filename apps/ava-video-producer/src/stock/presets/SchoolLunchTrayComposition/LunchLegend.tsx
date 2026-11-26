import { FoodSymbol } from "./FoodSymbol/FoodSymbol";
import { LunchCheckedLabel } from "./LunchCheckedLabel";
import type { Input } from "./SchoolLunchTrayComposition.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
/** Lunch Legend for the authored scene. */
export function LunchLegend({ input, accent }: Readonly<Props>): ReactNode {
  return input.plannedComponents.map((component, index) => {
    return (
      <g
        key={component.id}
        data-plan-key={component.id}
        transform={`translate(${48 + index * 220} 0)`}
      >
        <g transform="translate(12 74)">
          <FoodSymbol symbol={component.symbol} color={accent} />
        </g>
        <LunchCheckedLabel
          slotId={`plannedComponents.${index}.index`}
          x={28}
          y={79}
        />
        <LunchCheckedLabel
          slotId={`plannedComponents.${index}.label`}
          x={48}
          y={69}
        />
      </g>
    );
  });
}
