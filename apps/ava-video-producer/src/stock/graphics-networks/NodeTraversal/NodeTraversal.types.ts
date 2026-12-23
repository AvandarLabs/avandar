import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { NodeTraversalInput } from "../../presets/NodeTraversal/NodeTraversal.schema";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TraversalHop } from "./getTraversalScheduleFromRoute";
import type { TraversalLayout } from "./useTraversalLayout";

/** How the route summary follows the walk. */
export type TraversalRouteSummaryMode = "prefix" | "deferred" | "hidden";

/**
 * Rendering data shared within NodeTraversal.
 *
 * The optional summary mode and hold frame serve films that mount this
 * renderer directly, for example a study that holds the walk at one dock.
 * A stock request omits both, so the summary follows the authored
 * `showRouteLabel` as a growing prefix and nothing is held.
 */
export type Props = GraphicProps & {
  input: NodeTraversalInput;
  routeSummaryMode?: TraversalRouteSummaryMode;
  holdFrame?: number;
};
/** Rendering data shared within NodeTraversal. */
export type TraversalEdgesData = {
  frame: Props["frame"];
  accent: Props["accent"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  nodes: Props["input"]["nodes"];
  edges: Props["input"]["edges"];
  layout: TraversalLayout;
  /** The `getEdgeKey` of every edge the walk has docked across. */
  dockedEdges: ReadonlySet<string>;
  summary:
    | Readonly<{ label: string; reserveLabel: string; opacity: number }>
    | undefined;
};
/** Rendering data shared within NodeTraversal. */
export type TraversalNodesData = {
  frame: Props["frame"];
  accent: Props["accent"];
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  nodes: Props["input"]["nodes"];
  labels: TraversalLayout["labels"];
  visitedIndices: ReadonlySet<number>;
};
/** Rendering data shared within NodeTraversal. */
export type TraversalRouteData = {
  frame: Props["frame"];
  accent: Props["accent"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  layout: TraversalLayout;
  schedule: readonly TraversalHop[];
};
/** Rendering data shared within NodeTraversal. */
export type KeyedTraversalStep = {
  key: string;
  from: NodeTraversalInput["nodes"][number];
  to: NodeTraversalInput["nodes"][number];
  fromIndex: number;
  toIndex: number;
  stepOffset: number;
};
