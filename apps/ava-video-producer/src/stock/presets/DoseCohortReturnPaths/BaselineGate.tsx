import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BASELINE_X, CELL, getRowY } from "./cohortLayoutHelpers";
import type { ReactNode } from "react";

type Props = { numPeople: number };

/** Its sides, and where they turn into the top, over the first row. */
const GATE = { reach: 16, shoulder: -8, crown: -28 };

/** The one gate the whole cohort starts in. */
export function BaselineGate({ numPeople }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const [left, right] = [BASELINE_X - GATE.reach, BASELINE_X + GATE.reach];
  const shoulder = getRowY(0) + GATE.shoulder;
  const crown = getRowY(0) + GATE.crown;
  const ground = getRowY(numPeople - 1) + CELL.ground;
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d: `M${left} ${ground} V${shoulder} Q${BASELINE_X} ${crown} ${right} ${shoulder} V${ground}`,
      }}
      profile={sketch.shape}
      data-baseline-gate="true"
      stroke={color.line}
      fill="none"
    />
  );
}
