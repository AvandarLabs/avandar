import { getEdgeLabelCenter } from "./getEdgeLabelCenter";
import { getEdgeLabelSize } from "./getEdgeLabelSize";
import { getLaneOffsets, type Lane } from "./getLaneOffsets";
import { getPacketSizeFromStroke } from "./getPacketSizeFromStroke";
import type { Point, Rect } from "../../layout/SceneGeometry";
import type { GraphEdge } from "../../scenes.types";
import type {
  Corridor,
  NodeRects,
  Port,
  RingedEdge,
  RingedLabel,
} from "./ringedGraph.types";

/** An arrowhead's reach back from the end of its line, in line weights. */
const ARROW_LENGTH = 7;
/** Length of the mark for an arrival, where its card has the room. */
const MARK_IN_RADII = 4;
/** Half of an arrowhead's back edge, in line weights. */
const ARROW_HALF_WIDTH = 4;
/** Parts of the theme's size that a label tries where it finds no place. */
const SMALLER_SCALES = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3];

type LabelTheme = Parameters<typeof getEdgeLabelSize>[0]["theme"];
type EdgeBody = Omit<RingedEdge, "label">;
type EdgeOptions = {
  edge: GraphEdge;
  rects: NodeRects;
  lane: Lane;
  edgeWidth: number;
};
type GraphOptions = {
  edges: readonly GraphEdge[];
  rects: NodeRects;
  bounds: Rect;
  edgeWidth: number;
  labelTheme: LabelTheme;
};

/** Where a ray that starts inside a card leaves it. */
function _getPort({
  box,
  origin,
  direction,
  room,
}: Readonly<{
  box: Rect;
  origin: Point;
  direction: Point;
  room: number;
}>): Port {
  const reachX =
    direction.x === 0
      ? Infinity
      : (box.x + (direction.x > 0 ? box.width : 0) - origin.x) / direction.x;
  const reachY =
    direction.y === 0
      ? Infinity
      : (box.y + (direction.y > 0 ? box.height : 0) - origin.y) / direction.y;
  const reach = Math.min(reachX, reachY);
  const point = {
    x: origin.x + direction.x * reach,
    y: origin.y + direction.y * reach,
  };
  const isOnSide = reachX <= reachY;
  // The mark for an arrival may not run past a corner of its card.
  const toCorner = isOnSide
    ? Math.min(point.y - box.y, box.y + box.height - point.y)
    : Math.min(point.x - box.x, box.x + box.width - point.x);
  return {
    point,
    inward: isOnSide
      ? { x: -Math.sign(direction.x), y: 0 }
      : { x: 0, y: -Math.sign(direction.y) },
    markLength: Math.min(room, 2 * toCorner),
  };
}

/** Both ends of an edge, on the cards it connects. */
function _getPorts({ edge, rects, lane, edgeWidth }: Readonly<EdgeOptions>): {
  start: Port;
  end: Port;
} {
  const [from, to] = [rects.get(edge.from)!, rects.get(edge.to)!];
  const [a, b] = [from, to].map(({ x, y, width, height }) => {
    return { x: x + width / 2, y: y + height / 2 };
  });
  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  if (distance === 0) {
    throw new Error("Connected graph nodes cannot share a center");
  }
  const direction = { x: (b.x - a.x) / distance, y: (b.y - a.y) / distance };
  const [originA, originB] = [a, b].map(({ x, y }) => {
    return {
      x: x - direction.y * lane.shift,
      y: y + direction.x * lane.shift,
    };
  });
  const { radius, rimWidth } = getPacketSizeFromStroke({
    strokeWidth: edgeWidth,
  });
  const room = Math.min(radius * MARK_IN_RADII, lane.room - rimWidth);
  const back = { x: -direction.x, y: -direction.y };
  return {
    start: _getPort({ box: from, origin: originA, direction, room }),
    end: _getPort({ box: to, origin: originB, direction: back, room }),
  };
}

function _makeEdgeBody(options: Readonly<EdgeOptions>): EdgeBody {
  const { edge, edgeWidth } = options;
  const { start, end } = _getPorts(options);
  const arrowLength = edge.arrow === false ? 0 : ARROW_LENGTH * edgeWidth;
  const length = Math.hypot(
    end.point.x - start.point.x,
    end.point.y - start.point.y,
  );
  return {
    start,
    end,
    arrowLength,
    // On a short line a packet still has as much way to go as it is long.
    packet: getPacketSizeFromStroke({
      strokeWidth: edgeWidth,
      most: Math.max(1, (length - arrowLength) / 4),
    }),
  };
}

function _makeCorridor({
  edge,
  body,
  edgeWidth,
}: Readonly<{
  edge: GraphEdge;
  body: EdgeBody;
  edgeWidth: number;
}>): Corridor {
  const arrow = edge.arrow === false ? 0 : ARROW_HALF_WIDTH * edgeWidth;
  return {
    start: body.start.point,
    end: body.end.point,
    reach: Math.max(body.packet.radius, arrow),
  };
}

type PlaceOptions = Omit<Parameters<typeof getEdgeLabelCenter>[0], "size">;

/** A label in the largest size that has a free place beside its line. */
function _makeLabel({
  text,
  theme,
  ...place
}: PlaceOptions & Readonly<{ text: string; theme: LabelTheme }>): RingedLabel {
  const mostWidth = place.bounds.width;
  const tryScale = (scale: number) => {
    const size = getEdgeLabelSize({ text, theme, mostWidth, scale });
    return { size, ...getEdgeLabelCenter({ ...place, size }) };
  };
  const requested = tryScale(1);
  const free = requested.isFree
    ? requested
    : SMALLER_SCALES.map(tryScale).find(({ isFree }) => {
        return isFree;
      });
  // A graph with no room at all keeps its words at the size the theme asks.
  const { size, center } = free ?? requested;
  return { ...size, center };
}

/** The label of each edge that has one, placed one after the other. */
function _makeLabels({
  corridors,
  edges,
  rects,
  bounds,
  labelTheme,
}: Omit<GraphOptions, "edgeWidth"> &
  Readonly<{ corridors: ReadonlyMap<string, Corridor> }>): Map<
  string,
  RingedLabel
> {
  return edges.reduce((labels, { id, label }) => {
    if (!label) {
      return labels;
    }
    // A label stays clear of the ones that have their place already.
    const placed = [...labels.values()].map(({ center, width, height }) => {
      const [x, y] = [center.x - width / 2, center.y - height / 2];
      return { x, y, width, height };
    });
    const placedLabel = _makeLabel({
      text: label,
      theme: labelTheme,
      line: corridors.get(id)!,
      lines: [...corridors].flatMap(([otherId, corridor]) => {
        return otherId === id ? [] : [corridor];
      }),
      boxes: [...rects.values(), ...placed],
      bounds,
    });
    return labels.set(id, placedLabel);
  }, new Map<string, RingedLabel>());
}

/**
 * Where a graph with ringed packets draws each edge, its label and the marks
 * for its arrivals. Parallel edges keep a packet's width apart, and a label
 * stands beside its line, clear of cards, other lines and other labels.
 */
export function makeRingedEdgesFromGraph({
  edgeWidth,
  ...graph
}: Readonly<GraphOptions>): Map<string, RingedEdge> {
  const { edges, rects } = graph;
  const { radius } = getPacketSizeFromStroke({ strokeWidth: edgeWidth });
  const lanes = getLaneOffsets({ edges, rects, packetRadius: radius });
  const bodies = edges.map((edge) => {
    const lane = lanes.get(edge.id)!;
    return { edge, body: _makeEdgeBody({ edge, rects, lane, edgeWidth }) };
  });
  const corridors = new Map(
    bodies.map(({ edge, body }) => {
      return [edge.id, _makeCorridor({ edge, body, edgeWidth })] as const;
    }),
  );
  const labels = _makeLabels({ ...graph, corridors });
  return new Map(
    bodies.map(({ edge, body }) => {
      return [edge.id, { ...body, label: labels.get(edge.id) }] as const;
    }),
  );
}
