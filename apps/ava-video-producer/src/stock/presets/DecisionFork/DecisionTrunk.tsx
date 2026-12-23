import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JUNCTION } from "./DecisionRoute/DecisionRoute";
import { getForwardProgress } from "./DecisionRoute/getForwardProgress";
import type { ReactNode } from "react";

const TRUNK_TOP_Y = 174;
const SETUP_FROM = 16;
const SETUP_TO = 31;

/** The trunk from the scenario into the junction, drawn over the setup. */
export function DecisionTrunk({
  frame,
  accent,
}: Readonly<{ frame: number; accent: string }>): ReactNode {
  const edge = GraphicThemeHooks.useGraphicProps({ name: "Edge", props: {} });
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const progress = getForwardProgress({
    frame,
    from: SETUP_FROM,
    to: SETUP_TO,
    easing: motion.curve(edge.drawEasing),
  });
  const tipY = Motion.mix({ t: progress, from: TRUNK_TOP_Y, to: JUNCTION.y });
  return (
    <SketchedShape
      shape={{
        kind: "path",
        d: `M${JUNCTION.x} ${TRUNK_TOP_Y} L${JUNCTION.x} ${tipY}`,
      }}
      profile={edge.sketch}
      fill="none"
      stroke={accent}
      strokeWidth={scales.stroke(edge.strokeWidth)}
      strokeLinecap={edge.cap}
    />
  );
}
