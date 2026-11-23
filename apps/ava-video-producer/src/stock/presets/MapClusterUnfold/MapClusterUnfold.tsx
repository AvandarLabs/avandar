import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { ClusterLedger } from "./ClusterLedger";
import { ClusterPoints } from "./ClusterPoints/ClusterPoints";
import { ClusterTextSlots } from "./ClusterTextSlots";
import { useClusterTextSlots } from "./ClusterTextSlotsContext";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./MapClusterUnfold.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
const SCENE_FADE_AT = 0;
const CLUSTER_AT = 53;
const CLUSTER_FRAMES = 29;
const UNFOLD_AT = 99;
const UNFOLD_FRAMES = 40;
/**
 * The same supplied points contract into clusters and unfold without jitter.
 */
export function MapClusterUnfold({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <ClusterTextSlots input={input}>
      <ClusterDrawing frame={frame} input={input} accent={accent} />
    </ClusterTextSlots>
  );
}
function ClusterDrawing({
  frame,
  input,
  accent,
}: Readonly<Omit<Props, "id">>): ReactNode {
  const slots = useClusterTextSlots();
  const { color, stroke } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const grouping = _getGrouping({ frame, motion });
  return (
    <g opacity={motion.reveal(frame, SCENE_FADE_AT)}>
      <GeospatialLabels
        slots={slots}
        ids={[
          "copy.context",
          "copy.before",
          "copy.after",
          grouping > 0 ? "labels.clusters" : "labels.points",
        ]}
      />
      <StockRect
        x={48}
        y={140}
        width={480}
        height={360}
        fill={color.surface}
        stroke={color.line}
        strokeWidth={shapes.stroke(stroke.hairline)}
      />
      <ClusterPoints {...{ input, frame, grouping, accent }} />
      <ClusterLedger {...{ input, grouping, accent }} />
    </g>
  );
}
/** How far the points have contracted into clusters, 0 to 1 and back. */
function _getGrouping({
  frame,
  motion,
}: Readonly<{ frame: number; motion: VideoMotion }>): number {
  return frame <= UNFOLD_AT
    ? motion.ramp(
        frame,
        CLUSTER_AT,
        motion.scale(CLUSTER_FRAMES),
        motion.travel.easing,
      )
    : 1 -
        motion.ramp(
          frame,
          UNFOLD_AT,
          motion.scale(UNFOLD_FRAMES),
          motion.travel.easing,
        );
}
