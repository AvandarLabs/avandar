import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  CLUSTER_EPICURVE_LINK_ITEM,
  createClusterNeighbor,
  getClusterSlotDiagnostic,
} from "../ClusterEpicurveLinkTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ClusterEpicurveLink.schema";

type CopySlotSpec = Readonly<{
  fieldPath: readonly string[];
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  boxNeighbor?: string;
  shapeNeighbor?: string;
}>;

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _clearSlot(
  slot: TextSlot,
  obstacles: readonly StockObstacleBox[],
): StockTextRectangle {
  const bands =
    slot.policy === "single-line"
      ? (() => {
          const paint = getStockTextPaint(slot);
          return paint ? [paint] : [];
        })()
      : getStockSlotLineBounds(slot);
  return getBoundsClearedOfObstacles({
    bands,
    initial: CANVAS_EDGES,
    obstacles,
  });
}

function _getHeaderCopySpecs(input: Readonly<Input>): CopySlotSpec[] {
  return [
    {
      fieldPath: ["copy", "context"],
      text: input.copy.context,
      x: 40,
      y: 36,
      width: 880,
      fontSize: 18,
      maxLines: 2,
    },
    {
      fieldPath: ["copy", "map"],
      text: input.copy.map,
      x: 40,
      y: 80,
      width: 285,
      fontSize: 12,
      maxLines: 4,
      shapeNeighbor: "map.bracket",
    },
    {
      fieldPath: ["copy", "curve"],
      text: input.copy.curve,
      x: 345,
      y: 80,
      width: 280,
      fontSize: 12,
      maxLines: 4,
    },
    {
      fieldPath: ["copy", "unknown"],
      text: input.copy.unknown,
      x: 640,
      y: 84,
      width: 290,
      fontSize: 12,
      maxLines: 4,
      boxNeighbor: "cases.0.keyBox",
    },
  ];
}

function _getFooterCopySpecs(input: Readonly<Input>): CopySlotSpec[] {
  return [
    {
      fieldPath: ["copy", "selected"],
      text: input.copy.selected,
      x: 40,
      y: 496,
      width: 290,
      fontSize: 12,
      maxLines: 4,
    },
    {
      fieldPath: ["copy", "total"],
      text: input.copy.total,
      x: 350,
      y: 496,
      width: 290,
      fontSize: 12,
      maxLines: 4,
    },
    {
      fieldPath: ["copy", "unit"],
      text: input.copy.unit,
      x: 660,
      y: 496,
      width: 290,
      fontSize: 12,
      maxLines: 4,
      boxNeighbor: "cases.last.keyBox",
    },
    {
      fieldPath: ["counts", "selected"],
      text: String(input.investigationCaseIds.length),
      x: 40,
      y: 580,
      width: 150,
      fontSize: 28,
      maxLines: 1,
    },
    {
      fieldPath: ["counts", "total"],
      text: String(input.cases.length),
      x: 350,
      y: 580,
      width: 150,
      fontSize: 28,
      maxLines: 1,
    },
  ];
}

function _buildCopySlotFromSpec(
  spec: CopySlotSpec,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    CLUSTER_EPICURVE_LINK_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
  return {
    ...base,
    availableBounds: _clearSlot(base, obstacles),
    ...getClusterSlotDiagnostic({
      theme,
      boxNeighbor: spec.boxNeighbor
        ? createClusterNeighbor(spec.boxNeighbor, "sketch.box")
        : undefined,
      shapeNeighbor: spec.shapeNeighbor
        ? createClusterNeighbor(spec.shapeNeighbor, "sketch.shape")
        : undefined,
    }),
  };
}

/** Declares header, footer, count, and unknown-marker slots for the scene. */
export function getClusterCopySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): TextSlot[] {
  const specs = [..._getHeaderCopySpecs(input), ..._getFooterCopySpecs(input)];
  const unknownMarkerBase = getStockRawSlot(theme, {
    item: CLUSTER_EPICURVE_LINK_ITEM,
    slotId: "copy.unknownMarker",
    fieldPath: ["copy", "unknown"],
    text: "?",
    x: 620,
    y: 84,
    width: STOCK_TEXT_CANVAS.width,
    anchor: "start",
    nativeAttributes: true,
  });
  const unknownMarker: SingleLineTextSlot = {
    ...unknownMarkerBase,
    availableBounds: _clearSlot(unknownMarkerBase, obstacles),
    ...getClusterSlotDiagnostic({
      theme,
      boxNeighbor: createClusterNeighbor("cases.0.keyBox", "sketch.box"),
    }),
  };
  return [
    ...specs.map((spec) => {
      return _buildCopySlotFromSpec(spec, theme, obstacles);
    }),
    unknownMarker,
  ];
}
