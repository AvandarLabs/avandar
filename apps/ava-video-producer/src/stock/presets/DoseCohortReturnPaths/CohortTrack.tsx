import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CELL } from "./cohortLayoutHelpers";
import type { ReactNode } from "react";

type Props = { y: number };

/** The dashed ground of one person's row, from the gate past every visit. */
export function CohortTrack({ y }: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <SteadyShape
      shape={{ kind: "path", d: `M306 ${y + CELL.ground} H900` }}
      profile={sketch.shape}
      stroke={color.line}
      strokeDasharray={atomic.dash.sparse.join(" ")}
    />
  );
}
