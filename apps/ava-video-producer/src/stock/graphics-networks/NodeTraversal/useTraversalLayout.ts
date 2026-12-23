import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import {
  GRAPHIC_HEIGHT,
  GRAPHIC_WIDTH,
} from "../../graphics-common/graphicCanvas.constants";
import { useRouteSummaryBox } from "../../presets/NodeTraversal/TraversalRouteSummary/useRouteSummaryBox";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getArrowheadFromSegment } from "./getArrowheadFromSegment";
import { getLabelPlacementsFromNodes } from "./getLabelPlacementsFromNodes";
import {
  getEdgeOffsetFromEdges,
  getTrimmedSegmentFromPoints,
} from "./getTrimmedSegmentFromPoints";
import { LABEL_CLEARANCE } from "./NodeTraversal.constants";
import { getClearSpansFromLine } from "./traversalBoxes";
import type { NodeTraversalInput } from "../../presets/NodeTraversal/NodeTraversal.schema";
import type { TraversalArrowhead } from "./getArrowheadFromSegment";
import type {
  MeasuredNodeText,
  NodeLabelPlacement,
} from "./getLabelPlacementsFromNodes";
import type { TrimmedSegment } from "./getTrimmedSegmentFromPoints";
import type { LineSpan, TraversalBox, TraversalLine } from "./traversalBoxes";

/** The settled geometry of one directed edge and of a trail along it. */
export type TraversalEdgeLayout = Readonly<{
  segment: TrimmedSegment;
  /** What is drawn of the edge: all of it unless it breaks at a label. */
  spans: readonly LineSpan[];
  neutralHead: TraversalArrowhead | undefined;
  accentHead: TraversalArrowhead | undefined;
}>;

/** Where every edge and node label of one graph is drawn. */
export type TraversalLayout = Readonly<{
  /** Edge geometry by `getEdgeKey`. */
  edges: ReadonlyMap<string, TraversalEdgeLayout>;
  /** The place of each node's text, by node index. */
  labels: readonly NodeLabelPlacement[];
}>;

type DirectedPair = Readonly<{ fromIndex: number; toIndex: number }>;

/** Names a directed pair, so an edge and its hops share one geometry. */
export function getEdgeKey({ fromIndex, toIndex }: DirectedPair): string {
  return `${fromIndex}-${toIndex}`;
}

type EdgeBody = Omit<TraversalEdgeLayout, "spans"> &
  Readonly<{ key: string; shaft: TraversalLine }>;

function _getEdgeBodies({
  input,
  trim,
  strokes,
}: Readonly<{
  input: NodeTraversalInput;
  trim: number;
  strokes: Readonly<{ edge: number; route: number }>;
}>): EdgeBody[] {
  return input.edges.map(([fromIndex, toIndex]) => {
    const segment = getTrimmedSegmentFromPoints({
      from: input.nodes[fromIndex],
      to: input.nodes[toIndex],
      trim,
      offset: getEdgeOffsetFromEdges({
        edges: input.edges,
        fromIndex,
        toIndex,
      }),
    });
    return {
      key: getEdgeKey({ fromIndex, toIndex }),
      segment,
      shaft: {
        from: segment.from,
        to: segment.to,
        halfWidth: Math.max(strokes.edge, strokes.route) / 2,
      },
      neutralHead: getArrowheadFromSegment({
        segment,
        strokeWidth: strokes.edge,
      }),
      accentHead: getArrowheadFromSegment({
        segment,
        strokeWidth: strokes.route,
      }),
    };
  });
}

/** Each arrowhead as the thick line its wings sweep. */
function _getHeadLines(bodies: readonly EdgeBody[]): TraversalLine[] {
  return bodies.flatMap(({ segment, shaft, neutralHead, accentHead }) => {
    return [neutralHead, accentHead].flatMap((head) => {
      return head
        ? [
            {
              from: {
                x: segment.to.x - segment.direction.x * head.length,
                y: segment.to.y - segment.direction.y * head.length,
              },
              to: segment.to,
              halfWidth: head.halfWidth + shaft.halfWidth,
            },
          ]
        : [];
    });
  });
}

/** Breaks each edge wherever a label it could not avoid sits on it. */
function _getEdgeLayouts({
  bodies,
  labels,
}: Readonly<{
  bodies: readonly EdgeBody[];
  labels: readonly NodeLabelPlacement[];
}>): Map<string, TraversalEdgeLayout> {
  const boxes = labels.flatMap((placement) => {
    return placement.boxes;
  });
  return new Map(
    bodies.map(({ key, shaft, ...body }) => {
      const spans = getClearSpansFromLine({
        line: shaft,
        boxes,
        clearance: LABEL_CLEARANCE,
      });
      return [key, { ...body, spans }];
    }),
  );
}

/** Measures one line of node text at the size the theme paints it. */
function useNodeTextMeasure(): (
  options: Readonly<{ text: string; role: "label" | "detail" }>,
) => MeasuredNodeText {
  const { text: textTokens } = GraphicThemeHooks.useGraphicTokens();
  const theme = GraphicThemeHooks.useGraphicTheme();
  return ({ text, role }) => {
    const style = getEffectiveStockTextStyle({
      role: textTokens.graphic[role],
      codeRole: textTokens.graphic.code,
      fontSizes: theme.mantine.fontSizes,
    });
    const measured = getStockTextLayoutFromSlot(
      getSingleLineSlotFromHint({
        ...style,
        item: "node-traversal",
        tokenPath: `text.graphic.${role}`,
        text,
        x: 0,
        y: 0,
      }),
    );
    // Text the font cannot measure still takes room: about an em a letter.
    return {
      fontSize: style.fontSize,
      width: measured.ok ? measured.value.width : text.length * style.fontSize,
    };
  };
}

/** The header and caption text a moved node label may not cover. */
function useReservedBoxes(reserveLabel: string | undefined): TraversalBox[] {
  const { layout, text } = GraphicThemeHooks.useGraphicTokens();
  const { left, top, right, bottom } = useRouteSummaryBox(reserveLabel ?? "");
  const { eyebrowOrigin, captionBaseline } = layout.graphic;
  const band = { left: 0, right: GRAPHIC_WIDTH };
  return [
    { ...band, top: 0, bottom: eyebrowOrigin.y ?? 0 },
    {
      ...band,
      top: GRAPHIC_HEIGHT - captionBaseline - text.graphic.caption.fontSize,
      bottom: GRAPHIC_HEIGHT,
    },
    ...(reserveLabel === undefined ? [] : [{ left, top, right, bottom }]),
  ];
}

/**
 * The one settled layout `NodeTraversal` draws on every frame: each edge's
 * trimmed line and arrowheads, and each node's text clear of them.
 *
 * It depends on the graph and the theme and never on the frame, so text
 * holds still while the walk passes. `reserveLabel` is the full route the
 * header summary keeps room for, undefined when there is no summary.
 */
export function useTraversalLayout({
  input,
  trim,
  reserveLabel,
}: Readonly<{
  input: NodeTraversalInput;
  trim: number;
  reserveLabel: string | undefined;
}>): TraversalLayout {
  const node = GraphicThemeHooks.useGraphicProps({ name: "Node", props: {} });
  const edge = GraphicThemeHooks.useGraphicProps({ name: "Edge", props: {} });
  const route = GraphicThemeHooks.useGraphicProps({ name: "Route", props: {} });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const measure = useNodeTextMeasure();
  const reserved = useReservedBoxes(reserveLabel);
  const bodies = _getEdgeBodies({
    input,
    trim,
    strokes: {
      edge: scales.stroke(edge.strokeWidth),
      route: scales.stroke(route.strokeWidth),
    },
  });
  const labels = getLabelPlacementsFromNodes({
    nodes: input.nodes,
    texts: input.nodes.map(({ label, detail }) => {
      return {
        label: measure({ text: label, role: "label" }),
        detail: detail ? measure({ text: detail, role: "detail" }) : undefined,
      };
    }),
    node,
    trim,
    shafts: bodies.map(({ shaft }) => {
      return shaft;
    }),
    heads: _getHeadLines(bodies),
    reserved,
  });
  return { labels, edges: _getEdgeLayouts({ bodies, labels }) };
}
