import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  SETUP_TO,
  TRUNK_FROM,
  TRUNK_TOP_Y,
  getCueFadeProgress,
} from "./DecisionFork.constants";
import { JUNCTION } from "./decisionRouteHelpers/decisionRouteHelpers";
import type { ReactNode } from "react";

/** The trunk from the scenario into the junction, drawn over the setup. */
export function DecisionTrunk({
  frame,
  accent,
}: Readonly<{ frame: number; accent: string }>): ReactNode {
  const edge = GraphicThemeHooks.useGraphicProps({ name: "Edge", props: {} });
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const progress = getCueFadeProgress({
    frame,
    from: TRUNK_FROM,
    duration: motion.scale(edge.drawDuration),
    finishBy: SETUP_TO,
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
