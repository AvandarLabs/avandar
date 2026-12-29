import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HILL_GRADIENT } from "./sedimentScene/getHillYFromX";
import { STEWARD } from "./sedimentScene/sedimentScene.constants";
import { useSedimentStrokes } from "./useSedimentStrokes";
import type { StewardPose } from "./sedimentScene/getSedimentSceneFromFrame";
import type { ReactNode } from "react";

type Props = { pose: StewardPose; accent: string };

/** Heights of the body over the feet. */
const BODY = { hip: 20, shoulder: 38, neck: 50, head: 58 } as const;
/** Length of the upper arm, and of the lower arm. */
const ARM = 25;

/** An arm of fixed length from shoulder to hand, bent down at the elbow. */
function _getArmPath({
  shoulder,
  hand,
}: Readonly<{
  shoulder: { x: number; y: number };
  hand: { x: number; y: number };
}>): string {
  const run = { x: hand.x - shoulder.x, y: hand.y - shoulder.y };
  const reach = Math.hypot(run.x, run.y);
  const bend = Math.sqrt(Math.max(0, ARM ** 2 - (reach / 2) ** 2)) / reach;
  const elbow = {
    x: shoulder.x + run.x / 2 - run.y * bend,
    y: shoulder.y + run.y / 2 + run.x * bend,
  };
  return `M${shoulder.x} ${shoulder.y}L${elbow.x} ${elbow.y}L${hand.x} ${hand.y}`;
}

/** The land steward, both feet on the hill and one hand on their work. */
export function LandSteward({
  pose: { foot, hand },
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokes = useSedimentStrokes();
  const { stride } = STEWARD;
  const hipY = foot.y - BODY.hip;
  const step = stride * HILL_GRADIENT;
  const arm = _getArmPath({
    shoulder: { x: foot.x, y: foot.y - BODY.shoulder },
    hand,
  });
  return (
    <g>
      <g data-steward-head="physical">
        <SteadyShape
          shape={{ kind: "circle", cx: foot.x, cy: foot.y - BODY.head, r: 8 }}
          profile={sketch.shape}
          stroke={accent}
          strokeWidth={strokes.head}
        />
      </g>
      <g data-steward-body="physical">
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${foot.x} ${foot.y - BODY.neck}V${hipY}L${foot.x - stride} ${foot.y - step}M${foot.x} ${hipY}L${foot.x + stride} ${foot.y + step}${arm}`,
          }}
          profile={sketch.shape}
          stroke={accent}
          strokeWidth={strokes.body}
          strokeLinejoin="round"
        />
      </g>
      <circle data-hand="contact" cx={hand.x} cy={hand.y} r={3} fill={accent} />
    </g>
  );
}
