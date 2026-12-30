import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OutputDot } from "./OutputDot";
import { MERGE, OUTPUT_CONTACT, OUTPUT_FROM } from "./SourceMerge.constants";
import { useMergeLayout } from "./useMergeLayout";
import { useMergeLines } from "./useMergeLines";
import type { ReactNode } from "react";

type Props = Readonly<{
  frame: number;
  accent: string;
  showPackets: boolean;
}>;

/** Length of the trace already painted on the frame it launches. */
const LAUNCH_LENGTH = 7;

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
  const { output } = useMergeLines();
  const { hubReach, destinationEdge } = useMergeLayout();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  if (frame < OUTPUT_FROM) {
    return null;
  }
  const traveled = getSteadyProgress({
    frame,
    from: OUTPUT_FROM,
    to: OUTPUT_CONTACT,
    easing: motion.travel.easing,
  });
  const fromX = MERGE.x + hubReach;
  const tipX = Motion.mix({
    t: traveled,
    from: fromX + LAUNCH_LENGTH,
    to: destinationEdge,
  });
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
          strokeWidth={output}
          opacity={style.outEdgeAlpha}
        />
      </g>
      {showPackets && frame <= OUTPUT_CONTACT ? (
        <OutputDot tipX={tipX} accent={accent} />
      ) : null}
    </>
  );
}
