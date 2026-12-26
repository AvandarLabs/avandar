import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BOUNDARY_CUES } from "../boundaryCues.constants";
import { CARD, WAITING } from "../boundaryLayout.constants";
import type { ReactNode } from "react";

type Props = { frame: number; cardWidth: number };

/** The place beside the worker, well outside the plan, for what must wait. */
export function WaitingPlace({ frame, cardWidth }: Readonly<Props>): ReactNode {
  const { color, corner, dash } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const { x, margin } = WAITING;
  return (
    <CueFadeIn
      frame={frame}
      cue={BOUNDARY_CUES.turn}
      last={BOUNDARY_CUES.calm}
      step="reveal"
      data-waiting-place="true"
    >
      <SteadyRect
        x={x}
        y={CARD.laneY - margin}
        width={cardWidth + 2 * margin}
        height={CARD.height + 2 * margin}
        rx={scales.corner(corner.cell)}
        fill="none"
        stroke={color.highlight}
        strokeWidth={strokeWidth}
        strokeDasharray={dash.placeholder.join(" ")}
      />
    </CueFadeIn>
  );
}
