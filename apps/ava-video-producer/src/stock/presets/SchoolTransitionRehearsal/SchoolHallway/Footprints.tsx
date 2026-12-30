import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import type { ReactNode } from "react";

type Props = { learnerX: number; accent: string };

/** The footprints from the locker to the classroom. */
const PRINT = { first: 413, step: 42, y: 431, width: 14, height: 6 };
const NUM_PRINTS = 7;
/** How far the learner is past a print when it shows. */
const LEAD = 31;

/** The way the learner has walked from the locker, a print at a time. */
export function Footprints({ learnerX, accent }: Readonly<Props>): ReactNode {
  const quiet = useQuietLineColor({ accent, on: "ground" });
  return (
    <g>
      {Array.from({ length: NUM_PRINTS }, (_, index) => {
        const x = PRINT.first + index * PRINT.step;
        return x + LEAD <= learnerX ? (
          <rect
            key={index}
            data-footprint={index}
            x={x}
            y={PRINT.y + (index % 2) * 4}
            width={PRINT.width}
            height={PRINT.height}
            rx={PRINT.height / 2}
            fill={quiet}
          />
        ) : undefined;
      })}
    </g>
  );
}
