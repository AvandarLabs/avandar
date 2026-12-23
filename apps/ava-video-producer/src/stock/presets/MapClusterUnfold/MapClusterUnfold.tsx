import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClusterLedger } from "./ClusterLedger";
import { ClusterPoints } from "./ClusterPoints/ClusterPoints";
import { MAP_PLOT } from "./MapClusterUnfold.constants";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./MapClusterUnfold.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = GraphicProps & { input: Input };
const SCENE_FADE_AT = 0;
const CLUSTER_AT = 53;
const CLUSTER_FRAMES = 29;
const UNFOLD_AT = 99;
const UNFOLD_FRAMES = 40;

function _getHeadingLabels({
  input,
  heading,
  halfStroke,
  isRough,
}: Readonly<{
  input: Input;
  heading: "points" | "clusters";
  halfStroke: number;
  isRough: boolean;
}>): ComponentProps<typeof LabelSlots> {
  return {
    labels: [
      [input.copy.context, MAP_PLOT.x, 28, 864, 14, 1],
      [input.copy.before, MAP_PLOT.x, 58, 440, 14, 3],
      [input.copy.after, 600, 58, 312, 14, 3],
      [input.labels[heading], MAP_PLOT.x, 116, MAP_PLOT.width, 14, 2],
    ],
    fits: [
      { slotId: "copy.context", fieldPath: ["copy", "context"] },
      { slotId: "copy.before", fieldPath: ["copy", "before"] },
      { slotId: "copy.after", fieldPath: ["copy", "after"] },
      {
        slotId: `labels.${heading}`,
        fieldPath: ["labels", heading],
        bounds: {
          x: 0,
          y: 0,
          width: MAP_PLOT.x + MAP_PLOT.width,
          height: MAP_PLOT.y - halfStroke,
        },
        unsupportedGeometry: isRough ? "rough-shape" : undefined,
      },
    ],
  };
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

/** The supplied points contract into clusters and unfold without jitter. */
export function MapClusterUnfold({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, stroke, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const grouping = _getGrouping({ frame, motion });
  const strokeWidth = shapes.stroke(stroke.hairline);
  const labels = _getHeadingLabels({
    input,
    heading: grouping > 0 ? "clusters" : "points",
    halfStroke: strokeWidth / 2,
    isRough: Boolean(sketch.box.roughness),
  });
  return (
    <g opacity={motion.reveal(frame, SCENE_FADE_AT)}>
      <LabelSlots {...labels} />
      <StockRect
        {...MAP_PLOT}
        fill={color.surface}
        stroke={color.line}
        strokeWidth={strokeWidth}
      />
      <ClusterPoints {...{ input, frame, grouping, accent }} />
      <ClusterLedger {...{ input, grouping, accent }} />
    </g>
  );
}
