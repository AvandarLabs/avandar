import { Motion } from "../../../motion";
import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OutputDot } from "./OutputDot";
import {
  DESTINATION,
  MERGE,
  OUTPUT_CONTACT,
  OUTPUT_FROM,
} from "./SourceMerge.constants";
import type { ReactNode } from "react";

type Props = Readonly<{
  frame: number;
  accent: string;
  showPackets: boolean;
}>;

/** Share of the trace already painted on the frame it launches. */
const LAUNCH_SHARE = 0.06;

/**
 * The one outgoing trace from the hub's painted edge to the destination's
 * painted edge. Nothing of it exists before its launch frame; its front
 * reaches the destination exactly on the contact frame.
 */
export function OutputEdge({ frame, accent, showPackets }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { layout, sketch } = GraphicThemeHooks.useGraphicTokens();
  if (frame < OUTPUT_FROM) {
    return null;
  }
  const fromX = MERGE.x + style.mergeRadius;
  const toX = GRAPHIC_WIDTH - layout.graphic.margin - DESTINATION.width;
  const traveled = getSteadyProgress({
    frame,
    from: OUTPUT_FROM,
    to: OUTPUT_CONTACT,
    easing: motion.travel.easing,
  });
  const progress = LAUNCH_SHARE + (1 - LAUNCH_SHARE) * traveled;
  const tipX = Motion.mix({ t: progress, from: fromX, to: toX });
  return (
    <>
      <g data-merge-output-front="true">
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${fromX} ${MERGE.y} L${tipX} ${MERGE.y}`,
          }}
          profile={sketch.shape}
          fill="none"
          stroke={accent}
          strokeWidth={scales.stroke(style.outEdgeWidth)}
          opacity={style.outEdgeAlpha}
        />
      </g>
      {showPackets && frame <= OUTPUT_CONTACT ? (
        <OutputDot tipX={tipX} accent={accent} />
      ) : null}
    </>
  );
}
