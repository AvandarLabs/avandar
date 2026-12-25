import { getCircleNodeLabelPositions } from "../../graphics-common/CircleNode/getCircleNodeLabelPositions";
import {
  GRAPHIC_HEIGHT,
  GRAPHIC_WIDTH,
} from "../../graphics-common/graphicCanvas.constants";
import { LABEL_CLEARANCE, LABEL_SIDE_GAP } from "./NodeTraversal.constants";
import {
  areBoxesNear,
  getDistanceFromPointToBox,
  getSpanFromLineInBox,
} from "./traversalBoxes";
import type { ResolvedVideoComponents } from "../../../videoTheme/videoTheme.types";
import type { NodeTraversalInput } from "../../presets/NodeTraversal/NodeTraversal.schema";
import type { TraversalBox, TraversalLine } from "./traversalBoxes";

/** The measured width and size of one line of node text. */
export type MeasuredNodeText = Readonly<{ width: number; fontSize: number }>;

/** One node's label and its optional detail, already measured. */
export type MeasuredNodeLabel = Readonly<{
  label: MeasuredNodeText;
  detail?: MeasuredNodeText;
}>;

/** Where one node's text is painted, and the boxes it takes up. */
export type NodeLabelPlacement = Readonly<{
  x: number;
  labelY: number;
  detailY: number;
  /** The size the detail is set in, if the node has one. */
  detailSize?: number;
  anchor: "start" | "middle" | "end";
  boxes: readonly TraversalBox[];
}>;

type PlacementOptions = Readonly<{
  nodes: NodeTraversalInput["nodes"];
  /** The measured text of each node, by node index. */
  texts: readonly MeasuredNodeLabel[];
  node: Pick<
    ResolvedVideoComponents["Node"],
    "radiusLg" | "labelOffset" | "detailOffset"
  >;
  /** Each node's painted perimeter, which no moved label may enter. */
  trim: number;
  /** The body of every edge at its widest paint. */
  shafts: readonly TraversalLine[];
  /** The body of every arrowhead. */
  heads: readonly TraversalLine[];
  /** Fixed text a moved label may not cover, such as the header. */
  reserved: readonly TraversalBox[];
}>;

type Direction = Readonly<{
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
  /** Sideways shift, in text widths, of text above or below its node. */
  slide?: number;
}>;

/** Text height above and below its baseline, per unit of font size. */
const TEXT_ASCENT = 1;
const TEXT_DESCENT = 0.3;

/** Places beside a node to try, in order, once below it is taken. */
const DIRECTIONS: readonly Direction[] = [
  { x: 0, y: 1 },
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: -1 },
  { x: 0, y: 1, slide: 0.25 },
  { x: 0, y: 1, slide: -0.25 },
  { x: 0, y: -1, slide: 0.25 },
  { x: 0, y: -1, slide: -0.25 },
  { x: 0, y: 1, slide: 0.5 },
  { x: 0, y: 1, slide: -0.5 },
  { x: 0, y: -1, slide: 0.5 },
  { x: 0, y: -1, slide: -0.5 },
];

const ANCHORS = { "-1": "end", "0": "middle", "1": "start" } as const;

function _getTextBox({
  x,
  baseline,
  anchor,
  text,
}: Readonly<{
  x: number;
  baseline: number;
  anchor: NodeLabelPlacement["anchor"];
  text: MeasuredNodeText;
}>): TraversalBox {
  const shares = { start: 0, middle: 0.5, end: 1 };
  const left = x - text.width * shares[anchor];
  return {
    left,
    right: left + text.width,
    top: baseline - text.fontSize * TEXT_ASCENT,
    bottom: baseline + text.fontSize * TEXT_DESCENT,
  };
}

function _withBoxes({
  text,
  ...position
}: Readonly<
  Omit<NodeLabelPlacement, "boxes" | "detailSize"> & {
    text: MeasuredNodeLabel;
  }
>): NodeLabelPlacement {
  const { x, anchor, labelY, detailY } = position;
  return {
    ...position,
    detailSize: text.detail?.fontSize,
    boxes: [
      _getTextBox({ x, anchor, baseline: labelY, text: text.label }),
      ...(text.detail
        ? [_getTextBox({ x, anchor, baseline: detailY, text: text.detail })]
        : []),
    ],
  };
}

function _getPlacementBelow({
  options,
  index,
}: Readonly<{ options: PlacementOptions; index: number }>): NodeLabelPlacement {
  const { nodes, texts, node } = options;
  return _withBoxes({
    ...getCircleNodeLabelPositions({
      x: nodes[index].x,
      y: nodes[index].y,
      nodeRadius: node.radiusLg,
      node,
    }),
    anchor: "middle",
    text: texts[index],
  });
}

function _getPlacementBeside({
  options,
  index,
  direction,
  perimeter,
}: Readonly<{
  options: PlacementOptions;
  index: number;
  direction: Direction;
  /** The circle around the node its text stays outside. */
  perimeter: number;
}>): NodeLabelPlacement {
  const { node } = options;
  const { x, y } = options.nodes[index];
  const text = options.texts[index];
  // A corner of the text meets the perimeter on a diagonal, a side of it
  // everywhere else.
  const isDiagonal = direction.x !== 0 && direction.y !== 0;
  const reach = perimeter * (isDiagonal ? Math.SQRT1_2 : 1);
  const detailStep = node.detailOffset - node.labelOffset;
  const ascent = text.label.fontSize * TEXT_ASCENT;
  const height =
    ascent +
    (text.detail
      ? detailStep + text.detail.fontSize * TEXT_DESCENT
      : text.label.fontSize * TEXT_DESCENT);
  const tops = {
    "-1": y - reach - LABEL_CLEARANCE - height,
    "0": y - height / 2,
    "1": y + reach + LABEL_CLEARANCE,
  };
  const labelY = tops[direction.y] + ascent;
  return _withBoxes({
    x:
      x +
      direction.x * (reach + LABEL_SIDE_GAP) +
      (direction.slide ?? 0) *
        Math.max(text.label.width, text.detail?.width ?? 0),
    labelY,
    detailY: labelY + detailStep,
    anchor: ANCHORS[direction.x],
    text,
  });
}

function _isStruck({
  placement,
  lines,
  clearance,
}: Readonly<{
  placement: NodeLabelPlacement;
  lines: readonly TraversalLine[];
  clearance: number;
}>): boolean {
  return placement.boxes.some((box) => {
    return lines.some((line) => {
      return getSpanFromLineInBox({ line, box, clearance });
    });
  });
}

/** Whether a place is on the canvas and off every node and other text. */
function _isFree({
  placement,
  options,
  taken,
}: Readonly<{
  placement: NodeLabelPlacement;
  options: PlacementOptions;
  taken: readonly TraversalBox[];
}>): boolean {
  return placement.boxes.every((box) => {
    return (
      box.left >= LABEL_CLEARANCE &&
      box.right <= GRAPHIC_WIDTH - LABEL_CLEARANCE &&
      box.top >= LABEL_CLEARANCE &&
      box.bottom <= GRAPHIC_HEIGHT - LABEL_CLEARANCE &&
      options.nodes.every((point) => {
        return getDistanceFromPointToBox({ point, box }) >= options.trim;
      }) &&
      [...options.reserved, ...taken].every((other) => {
        return !areBoxesNear({
          first: box,
          second: other,
          clearance: LABEL_CLEARANCE,
        });
      })
    );
  });
}

type FindPlacementOptions = Readonly<{
  options: PlacementOptions;
  index: number;
  taken: readonly TraversalBox[];
  clearance: number;
}>;

/** The first free place around a node, or undefined when there is none. */
function _findFreePlacement({
  options,
  index,
  taken,
  clearance,
}: FindPlacementOptions): NodeLabelPlacement | undefined {
  const { shafts, heads, trim } = options;
  const headLength = Math.max(
    0,
    ...heads.map(({ from, to }) => {
      return Math.hypot(to.x - from.x, to.y - from.y);
    }),
  );
  // Right beside the node first, then out past the arrowheads around it.
  const rings = [trim, trim + headLength].map((perimeter) => {
    return DIRECTIONS.map((direction) => {
      return _getPlacementBeside({ options, index, direction, perimeter });
    }).filter((placement) => {
      return _isFree({ placement, options, taken });
    });
  });
  const candidates = rings.flatMap((ring) => {
    // An edge can break around a label, but its arrowhead cannot.
    return [[...shafts, ...heads], heads].flatMap((lines) => {
      return ring.filter((placement) => {
        return !_isStruck({ placement, lines, clearance });
      });
    });
  });
  return candidates[0];
}

function _getMovedPlacement({
  options,
  index,
  placements,
}: Readonly<{
  options: PlacementOptions;
  index: number;
  placements: readonly NodeLabelPlacement[];
}>): NodeLabelPlacement {
  const taken = placements.flatMap((placement, other) => {
    return other === index ? [] : placement.boxes;
  });
  // A full gap first, then any place the text and the ink only just miss.
  return (
    _findFreePlacement({ options, index, taken, clearance: LABEL_CLEARANCE }) ??
    _findFreePlacement({ options, index, taken, clearance: 0 }) ??
    placements[index]
  );
}

/**
 * A place for every node's text that no edge or arrowhead runs through.
 *
 * Text sits below its node, where the theme puts it. `useTraversalLayout`
 * calls this to move only the text an edge would strike, to the first free
 * place around its node. Text too wide for any free place takes one that is
 * clear of arrowheads, and the edge breaks there. Text with no such place
 * stays below its node, over whatever runs there.
 */
export function getLabelPlacementsFromNodes(
  options: PlacementOptions,
): NodeLabelPlacement[] {
  const below = options.nodes.map((_, index) => {
    return _getPlacementBelow({ options, index });
  });
  const lines = [...options.shafts, ...options.heads];
  return below.reduce<NodeLabelPlacement[]>((placements, placement, index) => {
    if (!_isStruck({ placement, lines, clearance: LABEL_CLEARANCE })) {
      return placements;
    }
    const moved = _getMovedPlacement({ options, index, placements });
    return placements.map((current, other) => {
      return other === index ? moved : current;
    });
  }, below);
}
