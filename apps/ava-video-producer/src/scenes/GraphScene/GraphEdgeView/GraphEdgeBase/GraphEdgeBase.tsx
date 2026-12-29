import { SketchedShape } from "../../../../stock/primitives/SketchedShape";
import { SteadyShape } from "../../../../stock/primitives/SteadyShape/SteadyShape";
import type { useVideoTokens } from "../../../../videoTheme/videoThemeHelpers";
import type { RingedEdge } from "../../ringed/ringedGraph.types";
import type { ReactNode } from "react";

/** Normalized edge path length. */
const EDGE_LENGTH = 1;
type Props = {
  tokens: ReturnType<typeof useVideoTokens>;
  scene: ReturnType<typeof useVideoTokens>["color"]["scene"];
  edgeWidth: number;
  reveal: number;
  path: string;
  ringedEdge: RingedEdge | undefined;
};
/** Renders graph edge base. */
export function GraphEdgeBase({
  tokens,
  scene,
  edgeWidth,
  reveal,
  path,
  ringedEdge,
}: Readonly<Props>): ReactNode {
  // Ringed packets ride this line, so a hand-drawn one may not stray far.
  const Shape = ringedEdge ? SteadyShape : SketchedShape;
  return (
    <Shape
      shape={{ kind: "path", d: path }}
      profile={tokens.sketch.shape}
      fill="none"
      stroke={scene.border}
      strokeWidth={edgeWidth}
      pathLength={EDGE_LENGTH}
      strokeDasharray={EDGE_LENGTH}
      strokeDashoffset={EDGE_LENGTH - reveal}
    />
  );
}
