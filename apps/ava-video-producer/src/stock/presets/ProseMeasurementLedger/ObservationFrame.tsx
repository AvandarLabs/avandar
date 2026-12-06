import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ObservationCaption } from "./ObservationCaption";
import type { getObservationSlotFromFrame } from "./getObservationSlotFromFrame";
import type { ReactNode } from "react";

type Props = {
  scene: ReturnType<typeof getObservationSlotFromFrame>;
  frame: number;
  accent: string;
};
/** One semantic slot reserves separate heading and complete-value rails. */
export function ObservationFrame({
  scene,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = scales.corner(6);
  // The stationary caption uses the settled border while the card fades in.
  const container = {
    left: scene.slotX,
    top: scene.slotY,
    width: 268,
    height: 100,
    radius,
    stroke: 0.5,
  };
  return (
    <g opacity={motion.ramp(frame, 56, motion.scale(20))}>
      <StockRect
        x={scene.slotX}
        y={scene.slotY}
        width={268}
        height={100}
        rx={radius}
        fill="none"
        stroke={accent}
        strokeOpacity={tokens.alpha.guide}
      />
      <g opacity={scene.captionOpacity}>
        <ObservationCaption scene={scene} container={container} />
      </g>
    </g>
  );
}
