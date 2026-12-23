import { Motion } from "../../../motion";
import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SketchedShape } from "../../primitives/SketchedShape";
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
  const progress = getSteadyProgress({
    frame,
    from: OUTPUT_FROM,
    to: OUTPUT_CONTACT,
    easing: motion.travel.easing,
  });
  const tipX = Motion.mix({ t: progress, from: fromX, to: toX });
  return (
    <>
      <g data-merge-output-front="true">
        <SketchedShape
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
