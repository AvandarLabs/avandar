import { TextLayout } from "../../../layout/TextLayout";
import { StageTheme } from "../../../StageTheme/StageTheme";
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

function _renderEdgeText({
  label,
  run,
  role,
  fontSizePx,
  fontSizeToken,
  color,
}: Readonly<{
  label: string | undefined;
  run: ReturnType<typeof TextLayout.measureTextRun>;
  role: Props["tokens"]["text"]["stage"]["sceneBody"];
  fontSizePx: number;
  fontSizeToken: string;
  color: string;
}>): ReactNode {
  if (!run) {
    return (
      <text
        fill={color}
        fontSize={fontSizeToken}
        textAnchor="middle"
        dominantBaseline="central"
      >
        {label}
      </text>
    );
  }
  return (
    <text
      y={TextLayout.getBaselineOffset({ run, mode: "cap-centered" })}
      fill={color}
      fontSize={fontSizePx}
      textAnchor="middle"
      style={StageTheme.getStageTextStyle({
        role,
        fields: ["fontFamily", "fontWeight"],
        sizePx: fontSizePx,
      })}
    >
      {label}
    </text>
  );
}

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
      {_renderEdgeText({
        label: edge.label,
        run,
        role,
        fontSizePx,
        fontSizeToken: fontSizes.xl,
        color: scene.mutedForeground,
      })}
    </g>
  );
}
