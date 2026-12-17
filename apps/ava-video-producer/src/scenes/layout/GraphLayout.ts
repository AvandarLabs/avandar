import { Motion } from "../../motion";
import { StageTheme } from "../StageTheme/StageTheme";
import { type Point, type Rect } from "./SceneGeometry";
import { TextLayout } from "./TextLayout";
import { validateGraphScene } from "./validateGraphScene";
import type { VideoMotion } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type {
  ResolvedTypeStyle,
  ResolvedVideoSemantic,
} from "../../videoTheme/videoTheme.types";
import type {
  FlowStep,
  GraphEdge,
  GraphNode,
  TraversalBeat,
} from "../scenes.types";

/** Vertical space a node reserves per list item, in pixels. */
export const GRAPH_ITEM_PITCH = 34;

/** Space between a node's heading and its first list item, in pixels. */
export const GRAPH_ITEM_GAP = 14;

/** Optional stage roles used to size graph node label and detail text. */
export type GraphNodeTextRoles = {
  label?: Readonly<ResolvedTypeStyle>;
  detail?: Readonly<ResolvedTypeStyle>;
};

type NodeTextHeightOptions = {
  node: GraphNode;
  width: number;
  roles?: Readonly<GraphNodeTextRoles>;
};

/** A dot travelling an edge during its own window of frames. */
export type GraphPacket = {
  atFrame: number;
  durationInFrames: number;
  direction?: "forward" | "reverse";
};

type PacketOptions = {
  frame: number;
  packets: readonly GraphPacket[];
  start: Point;
  end: Point;
  motion?: VideoMotion;
};

function _getNodeTextHeight({
  node,
  width,
  roles,
}: Readonly<NodeTextHeightOptions>): number {
  const label = TextLayout.fitTextLines({
    lines: [node.label],
    width: width - 40,
    height: node.detail ? 70 : 130,
    requested: 25,
    minimum: 19,
    role: roles?.label,
    defaultLineHeight: 1.22,
  });
  const detail = node.detail
    ? TextLayout.fitTextLines({
        lines: [node.detail],
        width: width - 40,
        height: 68,
        requested: 19,
        minimum: 16,
        role: roles?.detail ?? roles?.label,
        defaultLineHeight: 1.22,
      })
    : undefined;
  const labelHeight = label.layout
    ? label.layout.height
    : label.lines.length * label.fontSize * 1.22;
  const detailHeight = detail
    ? detail.layout
      ? detail.layout.height
      : detail.lines.length * detail.fontSize * 1.22
    : 0;
  return labelHeight + (detail ? 10 + detailHeight : 0);
}

function _graphNodeRect({
  node,
  bounds,
  roles,
}: Readonly<{
  node: GraphNode;
  bounds: Rect;
  roles?: Readonly<GraphNodeTextRoles>;
}>): Rect {
  const width = node.width
    ? node.width * bounds.width
    : Math.min(280, bounds.width * 0.205);
  const itemsHeight = node.items?.length
    ? GRAPH_ITEM_GAP + node.items.length * GRAPH_ITEM_PITCH
    : 0;
  const height = Math.max(
    128,
    Math.ceil(40 + _getNodeTextHeight({ node, width, roles }) + itemsHeight),
  );
  return {
    x: bounds.x + node.x * (bounds.width - width),
    y: bounds.y + node.y * (bounds.height - height),
    width,
    height,
  };
}

function _rectCenter(rect: Rect): Point {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

function _edgeEndpoints({ from, to }: Readonly<{ from: Rect; to: Rect }>): {
  start: Point;
  end: Point;
} {
  const a = _rectCenter(from);
  const b = _rectCenter(to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (!dx && !dy) {
    throw new Error("Connected graph nodes cannot share a center");
  }
  const intersect = ({
    box,
    origin,
    x,
    y,
  }: {
    box: Rect;
    origin: Point;
    x: number;
    y: number;
  }): Point => {
    const t = Math.min(
      x === 0 ? Infinity : box.width / 2 / Math.abs(x),
      y === 0 ? Infinity : box.height / 2 / Math.abs(y),
    );
    return { x: origin.x + x * t, y: origin.y + y * t };
  };
  return {
    start: intersect({ box: from, origin: a, x: dx, y: dy }),
    end: intersect({ box: to, origin: b, x: -dx, y: -dy }),
  };
}

function _offsetEdgeEndpoints({
  from,
  to,
  offset,
}: Readonly<{ from: Rect; to: Rect; offset: number }>): {
  start: Point;
  end: Point;
} {
  const a = _rectCenter(from);
  const b = _rectCenter(to);
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const reach = (offset * Math.min(from.height, to.height)) / 2;
  const shiftX = (-(b.y - a.y) / length) * reach;
  const shiftY = ((b.x - a.x) / length) * reach;
  const shift = (rect: Rect) => {
    return { ...rect, x: rect.x + shiftX, y: rect.y + shiftY };
  };
  return _edgeEndpoints({ from: shift(from), to: shift(to) });
}

function _getPacketPositions({
  frame,
  packets,
  start,
  end,
  motion = StageTheme.getClassicStageMotion(),
}: Readonly<PacketOptions>): Point[] {
  return packets
    .filter((packet) => {
      return (
        frame > packet.atFrame &&
        frame < packet.atFrame + packet.durationInFrames
      );
    })
    .map((packet) => {
      const travel = motion.ramp(
        frame,
        packet.atFrame,
        packet.durationInFrames,
        motion.travel.easing,
      );
      const along = packet.direction === "reverse" ? 1 - travel : travel;
      return {
        x: Motion.mix({ t: along, from: start.x, to: end.x }),
        y: Motion.mix({ t: along, from: start.y, to: end.y }),
      };
    });
}

function _flowNodes(steps: FlowStep[]): GraphNode[] {
  if (!steps.length || steps.length > 6) {
    throw new Error("FlowchartScene needs 1 to 6 steps");
  }
  const columns = Math.min(3, steps.length);
  const rows = Math.ceil(steps.length / columns);
  return steps.map((step, index) => {
    const row = Math.floor(index / columns);
    const column = row % 2 ? columns - 1 - (index % columns) : index % columns;
    return {
      ...step,
      x: columns === 1 ? 0.5 : column / (columns - 1),
      y: rows === 1 ? 0.5 : row / (rows - 1),
    };
  });
}

function _nodeHighlight({
  frame,
  nodeId,
  traversal,
  motion = StageTheme.getClassicStageMotion(),
}: Readonly<{
  frame: number;
  nodeId: string;
  traversal: TraversalBeat[];
  motion?: VideoMotion;
}>): number {
  const easing = motion.reveal.easing;
  return Math.max(
    0,
    ...traversal.map((beat, index) => {
      return beat.nodeId !== nodeId
        ? 0
        : motion.ramp(frame, beat.atFrame, motion.chip, easing) *
            (index + 1 === traversal.length
              ? 1
              : 1 -
                motion.ramp(
                  frame,
                  traversal[index + 1].atFrame,
                  motion.chip,
                  easing,
                ));
    }),
  );
}

function _edgeHighlight({
  frame,
  edge,
  traversal,
  motion = StageTheme.getClassicStageMotion(),
}: Readonly<{
  frame: number;
  edge: GraphEdge;
  traversal: TraversalBeat[];
  motion?: VideoMotion;
}>): number {
  let amount = 0;
  traversal.forEach((beat, index) => {
    if (
      index &&
      traversal[index - 1].nodeId === edge.from &&
      beat.nodeId === edge.to
    ) {
      amount = Math.max(
        amount,
        motion.ramp(frame, beat.atFrame, motion.sheet, motion.reveal.easing),
      );
    }
  });
  return amount;
}

function _getEdgeLabelWidth({
  label,
  fontSizes,
  text,
}: Readonly<{
  label: string | undefined;
  fontSizes: Readonly<{ xl: string }>;
  text: ResolvedVideoSemantic["text"];
}>): number {
  return label
    ? TextLayout.measureTextWidth({
        text: label,
        fontSize: Number.parseFloat(fontSizes.xl),
        role: text.stage.sceneBody,
      }) + 24
    : 0;
}

/** Positions graph nodes, edges, packets, and highlights for diagram scenes. */
export const GraphLayout = {
  /** Validates graph node bounds, edge references, and traversal ordering. */
  validateGraph: validateGraphScene,
  /** Places a node's card in the scene, tall enough for its text. */
  graphNodeRect: _graphNodeRect,
  /** Returns the center point of a rectangle. */
  rectCenter: _rectCenter,
  /** Returns where an edge between two cards meets each card's border. */
  edgeEndpoints: _edgeEndpoints,
  /** Returns edge endpoints shifted sideways to keep parallel edges apart. */
  offsetEdgeEndpoints: _offsetEdgeEndpoints,
  /** Returns the position of each packet in flight along an edge at a frame. */
  getPacketPositions: _getPacketPositions,
  /** Lays 1 to 6 flowchart steps out as a serpentine grid of graph nodes. */
  flowNodes: _flowNodes,
  /** Returns a node's highlight at a frame, 0 to 1, from the traversal. */
  nodeHighlight: _nodeHighlight,
  /** Returns an edge's highlight at a frame, 0 to 1, from the traversal. */
  edgeHighlight: _edgeHighlight,
  /**
   * The width of an edge's label pill, or 0 for an unlabelled edge. Use it
   * wherever the pill is sized, for example to draw an edge label or to check
   * before a render that its glyphs can be measured.
   */
  getEdgeLabelWidth: _getEdgeLabelWidth,
};
