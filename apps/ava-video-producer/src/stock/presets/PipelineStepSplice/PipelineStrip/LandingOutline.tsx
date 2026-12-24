import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SpliceModuleShared } from "../SpliceModule/SpliceModuleShared/SpliceModuleShared";
import type { ReactNode } from "react";

type Props = { x: number; y: number; opacity: number };

/**
 * The empty place the new card comes down into. Drawn by `PipelineStrip` from
 * the moment the gap is open until the card fills it.
 */
export function LandingOutline({ x, y, opacity }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { width, height } = SpliceModuleShared.STEP_BOX;
  return (
    <g data-landing-outline="" opacity={opacity}>
      <SteadyShape
        shape={{ kind: "rect", x, y, width, height }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
        strokeWidth={scales.stroke(tokens.stroke.hairline)}
        strokeDasharray={tokens.dash.placeholder.join(" ")}
      />
    </g>
  );
}
