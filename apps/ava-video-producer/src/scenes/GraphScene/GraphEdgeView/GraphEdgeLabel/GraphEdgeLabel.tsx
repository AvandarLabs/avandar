import { TextLayout } from "../../../layout/TextLayout";
import { GraphEdgeText } from "./GraphEdgeText";
import type { useVideoShapeScales } from "../../../../videoTheme/useVideoShapeScales";
import type {
  useVideoTheme,
  useVideoTokens,
} from "../../../../videoTheme/videoThemeHelpers";
import type { Point } from "../../../layout/SceneGeometry";
import type { GraphEdge } from "../../../scenes.types";
import type { ReactNode } from "react";

type Props = {
  tokens: ReturnType<typeof useVideoTokens>;
  scales: ReturnType<typeof useVideoShapeScales>;
  scene: ReturnType<typeof useVideoTokens>["color"]["scene"];
  edge: GraphEdge;
  fontSizes: ReturnType<typeof useVideoTheme>["mantine"]["fontSizes"];
  start: Point;
  end: Point;
  labelWidth: number;
};

/** Renders a graph edge pill, cap-centered for curated faces. */
export function GraphEdgeLabel({
  tokens,
  scales,
  scene,
  edge,
  fontSizes,
  start,
  end,
  labelWidth,
}: Readonly<Props>): ReactNode {
  const fontSizePx = Number.parseFloat(fontSizes.xl);
  const role = tokens.text.stage.sceneBody;
  const run = edge.label
    ? TextLayout.measureTextRun({
        text: edge.label,
        fontSize: fontSizePx,
        role,
      })
    : undefined;
  const pillHeight = run ? Math.max(34, Math.ceil(run.bounds.height + 12)) : 34;
  return (
    <g
      transform={`translate(${(start.x + end.x) / 2}, ${(start.y + end.y) / 2})`}
    >
      <rect
        x={-labelWidth / 2}
        y={-pillHeight / 2}
        width={labelWidth}
        height={pillHeight}
        rx={scales.corner(tokens.corner.cell)}
        fill={scene.ground}
      />
      <GraphEdgeText
        label={edge.label}
        run={run}
        role={role}
        fontSizePx={fontSizePx}
        fontSizeToken={fontSizes.xl}
        color={scene.mutedForeground}
      />
    </g>
  );
}
