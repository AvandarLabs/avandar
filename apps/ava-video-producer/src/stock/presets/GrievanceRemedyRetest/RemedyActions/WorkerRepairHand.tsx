import { Motion } from "../../../../motion";
import { getArmPathFromShoulder } from "../../../primitives/PersonGlyph/getArmPathFromShoulder";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  frame: number;
};
/** The worker's hand, carrying the replacement part in and out. */
export function WorkerRepairHand({ frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const replacement = motion.ramp(frame, 56, motion.scale(22));
  const armPath = getArmPathFromShoulder({
    shoulder: { x: 760, y: 310 },
    hand: {
      x: Motion.mix({ t: replacement, from: 742, to: 562 }),
      y: Motion.mix({ t: replacement, from: 374, to: 330 }),
    },
    size: 48,
    side: "left",
  });
  return (
    <SketchedShape
      shape={{ kind: "path", d: armPath }}
      profile={tokens.sketch.shape}
      data-repair-hand="worker"
      fill="none"
      stroke={tokens.color.accentAlt}
      strokeWidth={scales.stroke(5)}
      strokeLinecap="round"
    />
  );
}
