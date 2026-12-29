import { Motion } from "../../../../motion";
import { positioned } from "../../../positioned";
import { _CornerTicks } from "../../_CornerTicks";
import { GraphNodeItems } from "../../GraphNodeItems/GraphNodeItems";
import { GraphNodeDetail } from "../GraphNodeDetail/GraphNodeDetail";
import { GraphNodeLabel } from "../GraphNodeLabel/GraphNodeLabel";
import type { useVideoMotion } from "../../../../videoTheme/useVideoMotion";
import type { useVideoShapeScales } from "../../../../videoTheme/useVideoShapeScales";
import type {
  useVideoTheme,
  useVideoTokens,
} from "../../../../videoTheme/videoThemeHelpers";
import type { Rect } from "../../../layout/SceneGeometry";
import type { TextLayout } from "../../../layout/TextLayout";
import type { GraphNode } from "../../../scenes.types";
import type { RingedGraph } from "../../ringed/ringedGraph.types";
import type { CSSProperties, ReactNode } from "react";

/** Node entry rise in pixels. */
const NODE_RISE = 10;
type Props = {
  staggerFrames: number;
  entranceFrame: number;
  ringed: RingedGraph | undefined;
  tokens: ReturnType<typeof useVideoTokens>;
  motion: ReturnType<typeof useVideoMotion>;
  scales: ReturnType<typeof useVideoShapeScales>;
  spacing: ReturnType<typeof useVideoTheme>["mantine"]["spacing"];
  scene: ReturnType<typeof useVideoTokens>["color"]["scene"];
  cardTitle: ReturnType<typeof useVideoTokens>["text"]["stage"]["cardTitle"];
  revealAtFrame: number;
  node: GraphNode;
  index: number;
  nodeBorderWidth: number;
  rect: Rect;
  active: number;
  label: ReturnType<typeof TextLayout.fitTextLines>;
  detail: ReturnType<typeof TextLayout.fitTextLines> | undefined;
};
/** The border and fill of a card, or neither where corner ticks frame it. */
function _getGraphNodeFrameStyle({
  node,
  nodeBorderWidth,
  active,
  scene,
}: Readonly<
  Pick<Props, "node" | "nodeBorderWidth" | "active" | "scene">
>): CSSProperties {
  if (node.frame === "ticks") {
    return { border: "none", background: "transparent" };
  }
  const line = Motion.mixToken({
    t: active,
    from: scene.border,
    to: scene.brandStrong,
  });
  return {
    border: `${nodeBorderWidth}px solid ${line}`,
    background: Motion.mixToken({
      t: active,
      from: scene.card,
      to: scene.brandSoft,
    }),
  };
}

/** Styles the node card at its sampled entrance and traversal state. */
function _getGraphNodeStyleFromState(
  options: Readonly<Omit<Props, "label" | "detail">>,
): CSSProperties {
  const { tokens, motion, scales, spacing, scene, node, rect } = options;
  const { border, background } = _getGraphNodeFrameStyle(options);
  const enterAt = options.revealAtFrame + options.index * options.staggerFrames;
  return {
    ...positioned(rect),
    display: "flex",
    flexDirection: "column",
    padding: spacing.xs,
    justifyContent: node.items?.length ? "flex-start" : "center",
    border,
    borderRadius: scales.corner(tokens.corner.scene),
    background,
    // Otherwise the words take the color of the scene around the card.
    color: options.ringed ? scene.foreground : undefined,
    ...motion.enter(options.entranceFrame, enterAt, { y: NODE_RISE }),
  };
}

/** Renders graph node card. */
export function GraphNodeCard({
  node,
  label,
  detail,
  ...content
}: Readonly<Props>): ReactNode {
  const { entranceFrame, staggerFrames, revealAtFrame, index } = content;
  const { motion, scene, nodeBorderWidth } = content;
  return (
    <article
      key={node.id}
      aria-label={node.label}
      style={_getGraphNodeStyleFromState({ node, ...content })}
    >
      <GraphNodeLabel label={label} {...content} />
      {detail ? <GraphNodeDetail detail={detail} {...content} /> : null}
      <GraphNodeItems
        node={node}
        frame={entranceFrame}
        at={revealAtFrame + index * staggerFrames + motion.panel}
        staggerFrames={staggerFrames}
        motion={motion}
        color={scene.mutedForeground}
        role={content.cardTitle}
      />
      {node.frame === "ticks" ? (
        <_CornerTicks line={`${nodeBorderWidth}px solid ${scene.border}`} />
      ) : null}
    </article>
  );
}
