import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CLUSTER_CUES } from "./clusterCues.constants";
import { ClusterHeadings } from "./ClusterHeadings";
import { ClusterLedger } from "./ClusterLedger/ClusterLedger";
import { ClusterPoints } from "./ClusterPoints/ClusterPoints";
import { MAP_PLOT } from "./MapClusterUnfold.constants";
import { useClusterScene } from "./useClusterScene/useClusterScene";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./MapClusterUnfold.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * The same points move into their groups and back to their own places. The
 * list beside the map and the total never change.
 */
export function MapClusterUnfold({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("hairline");
  const scene = useClusterScene({ input, frame, accent });
  const opening = getCueProgress({
    frame,
    cue: 0,
    frames: reveal.duration,
    last: CLUSTER_CUES.points,
    easing: reveal.easing,
  });
  return (
    <g opacity={opening}>
      <ClusterHeadings {...{ input, phaseName: scene.phase.name }} />
      <SteadyRect
        {...{ ...MAP_PLOT, strokeWidth }}
        fill={color.surface}
        stroke={color.line}
      />
      <ClusterPoints {...{ input, frame, scene, accent }} />
      <ClusterLedger {...{ input, frame, scene, accent }} />
    </g>
  );
}
