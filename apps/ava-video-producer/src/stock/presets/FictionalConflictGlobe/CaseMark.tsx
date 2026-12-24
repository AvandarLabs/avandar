import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCaseCross } from "./useCaseCross";
import type { ReactNode } from "react";

type Props = { id: string; x: number; y: number; color: string };

/** The mark of one case on the globe. */
export function CaseMark({ id, x, y, color }: Readonly<Props>): ReactNode {
  const cross = useCaseCross({ x, y });
  return (
    <g data-incident-id={id} data-x={x} data-y={y}>
      <SteadyShape {...cross} data-incident-cross={id} stroke={color} />
    </g>
  );
}
