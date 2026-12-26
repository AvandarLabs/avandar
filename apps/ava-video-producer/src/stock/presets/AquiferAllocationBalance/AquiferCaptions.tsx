import { FitText } from "../../primitives/FitText/FitText";
import type { Input } from "./AquiferAllocationBalance.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
type Caption = [
  slotId: string,
  text: string,
  x: number,
  y: number,
  width: number,
  maxLines: number,
];

function _getCaptions(input: Readonly<Input>): Caption[] {
  return [
    ["boundary.label", input.boundary.label, 32, 28, 420, 3],
    ["boundary.periodLabel", input.boundary.periodLabel, 500, 28, 428, 3],
    ["boundary.scopeLabel", input.boundary.scopeLabel, 32, 91, 896, 1],
    ["decision.actorLabel", input.decision.actorLabel, 32, 128, 420, 3],
    ["decision.actionLabel", input.decision.actionLabel, 500, 128, 428, 3],
    ["copy.unit", input.copy.unit, 740, 410, 188, 1],
    ["copy.disclaimer", input.copy.disclaimer, 32, 589, 896, 1],
  ];
}

/** Boundary and period copy delimit the diagram. */
export function AquiferCaptions({ input }: Readonly<Props>): ReactNode {
  return (
    <g>
      {_getCaptions(input).map(([slotId, text, x, y, width, maxLines]) => {
        return (
          <FitText
            key={slotId}
            {...{ text, x, y, width, maxLines }}
            fit={{ slotId, fieldPath: slotId.split(".") }}
            fontSize={12}
            breakLongWords
            normalizeWhitespace
          />
        );
      })}
    </g>
  );
}
