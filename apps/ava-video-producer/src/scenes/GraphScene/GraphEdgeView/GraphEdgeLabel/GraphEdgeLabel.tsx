import { TextLayout } from "../../../layout/TextLayout";
import { GraphEdgeText } from "./GraphEdgeText";
import type { useVideoShapeScales } from "../../../../videoTheme/useVideoShapeScales";
import type {
  useVideoTheme,
  useVideoTokens,
} from "../../../../videoTheme/videoThemeHelpers";
import type { Point } from "../../../layout/SceneGeometry";
import type { GraphEdge } from "../../../scenes.types";
import type { RingedEdge, RingedLabel } from "../../ringed/ringedGraph.types";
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
  ringedEdge?: RingedEdge;
};

/** The pill of a label: beside its line under ringed packets, or on it. */
function _getPillPlace({
  start,
  end,
  labelWidth,
  ringedEdge,
  run,
}: Pick<Props, "start" | "end" | "labelWidth" | "ringedEdge"> & {
  run: ReturnType<typeof TextLayout.measureTextRun>;
}): Pick<RingedLabel, "center" | "width" | "height"> {
  return (
    ringedEdge?.label ?? {
      center: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
      width: labelWidth,
      height: run ? Math.max(34, Math.ceil(run.bounds.height + 12)) : 34,
    }
  );
}

/** Renders a graph edge pill, cap-centered for curated faces. */
export function GraphEdgeLabel({
  tokens,
  scales,
  scene,
  edge,
  fontSizes,
  ...line
}: Readonly<Props>): ReactNode {
  const place = line.ringedEdge?.label;
  const fontSizePx = place?.fontSize ?? Number.parseFloat(fontSizes.xl);
  const role = tokens.text.stage.sceneBody;
  const run = edge.label
    ? TextLayout.measureTextRun({
        text: edge.label,
        fontSize: fontSizePx,
        role,
      })
    : undefined;
  const { center, width, height } = _getPillPlace({ ...line, run });
  return (
    <g transform={`translate(${center.x}, ${center.y})`}>
      <rect
        x={-width / 2}
        y={-height / 2}
        width={width}
        height={height}
        rx={scales.corner(tokens.corner.cell)}
        fill={scene.ground}
      />
      <GraphEdgeText
        label={edge.label}
        run={run}
        role={role}
        fontSizePx={fontSizePx}
        fontSizeToken={place ? `${fontSizePx}px` : fontSizes.xl}
        isSpaced={place !== undefined}
        color={scene.mutedForeground}
      />
    </g>
  );
}
