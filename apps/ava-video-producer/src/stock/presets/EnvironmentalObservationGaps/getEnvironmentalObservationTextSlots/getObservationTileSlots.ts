import { propEq } from "@avandar/utils";
import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  OBSERVATION_GAPS_ITEM,
  OBSERVATION_UNIT_HALF_STROKE,
  createObservationNeighbor,
  getObservationSlotDiagnostic,
  type ObservationFramePose,
  type ObservationThemeMetrics,
} from "../EnvironmentalObservationGapsTextGeometry";
import { getObservationTileInnerObstacles } from "./getObservationObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { makeObservationLayoutFromInput } from "../makeObservationLayoutFromInput";

type TileSlotsOptions = {
  input: Input;
  layout: ReturnType<typeof makeObservationLayoutFromInput>;
  theme: ResolvedVideoTheme;
  timeline: readonly ObservationFramePose[];
  metrics: ObservationThemeMetrics;
};

function _getTileCanvasBounds(
  poses: readonly ObservationFramePose[],
): StockTextRectangle {
  const deltaYs = poses.map((pose) => {
    return pose.deltaY;
  });
  const minDeltaY = deltaYs.length > 0 ? Math.min(...deltaYs) : 0;
  const maxDeltaY = deltaYs.length > 0 ? Math.max(...deltaYs) : 0;
  return {
    x: STOCK_TEXT_CANVAS.x,
    y: STOCK_TEXT_CANVAS.y - minDeltaY,
    width: STOCK_TEXT_CANVAS.width,
    height: Math.max(0.01, STOCK_TEXT_CANVAS.height - maxDeltaY + minDeltaY),
  };
}

function _clearCellSlot<TSlot extends TextSlot>(
  slot: TSlot,
  cell: Readonly<{ x: number; y: number; width: number; height: number }>,
  canvasBounds: Readonly<StockTextRectangle>,
  obstacles: readonly StockObstacleBox[],
): TSlot {
  const half = OBSERVATION_UNIT_HALF_STROKE;
  const innerCell: StockTextRectangle = {
    x: cell.x + half,
    y: cell.y + half,
    width: Math.max(0.01, cell.width - half * 2),
    height: Math.max(0.01, cell.height - half * 2),
  };
  const intersected = getIntersectedStockBounds(innerCell, canvasBounds);
  const bands =
    slot.policy === "single-line"
      ? (() => {
          const paint = getStockTextPaint(slot);
          return paint ? [paint] : [];
        })()
      : getStockSlotLineBounds(slot);
  return {
    ...slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: {
        left: intersected.x,
        top: intersected.y,
        right: intersected.x + intersected.width,
        bottom: intersected.y + intersected.height,
      },
      obstacles,
    }),
  };
}

function _getCellCopySlots(
  options: Readonly<TileSlotsOptions>,
  tileObstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const { input, layout, theme, timeline } = options;
  const visiblePoses = timeline.filter((pose) => {
    return pose.unfold > 0;
  });
  const canvasBounds = _getTileCanvasBounds(visiblePoses);
  const hasChecks = input.fieldChecks.length > 0;
  const diagnostic = getObservationSlotDiagnostic({
    theme,
    boxNeighbor: createObservationNeighbor("tile.cells", "sketch.box"),
    shapeNeighbor: hasChecks
      ? createObservationNeighbor("tile.checks", "sketch.shape")
      : undefined,
    motionNeighbor: createObservationNeighbor(
      "tile.unfold",
      "motion.travel.easing",
    ),
    motionKinds: hasChecks ? ["travel", "reveal"] : ["travel"],
  });
  return layout.cells.flatMap((cell, index) => {
    const labelSlot = _clearCellSlot(
      {
        ...getStockLabelSlot(
          theme,
          OBSERVATION_GAPS_ITEM,
          ["cells", index, "label"],
          cell.label,
          cell.x + 10,
          cell.y + 14,
          cell.width - 20,
          12,
          3,
        ),
        ...diagnostic,
      },
      cell,
      canvasBounds,
      tileObstacles,
    );
    const valueSlot = _clearCellSlot(
      {
        ...getStockLabelSlot(
          theme,
          OBSERVATION_GAPS_ITEM,
          ["cells", index, "value"],
          cell.value === null ? "?" : String(cell.value),
          cell.x + 10,
          cell.y + 58,
          cell.width - 20,
          12,
          2,
        ),
        ...diagnostic,
      },
      cell,
      canvasBounds,
      tileObstacles,
    );
    return [labelSlot, valueSlot];
  });
}

function _getCheckBadgeSlots(
  options: Readonly<TileSlotsOptions>,
  tileObstacles: readonly StockObstacleBox[],
): SingleLineTextSlot[] {
  const { layout, theme, timeline } = options;
  const diagnostic = getObservationSlotDiagnostic({
    theme,
    boxNeighbor: createObservationNeighbor("tile.cells", "sketch.box"),
    shapeNeighbor: createObservationNeighbor("tile.checks", "sketch.shape"),
    motionNeighbor: createObservationNeighbor(
      "tile.checks",
      "motion.travel.easing",
    ),
    motionKinds: ["travel", "reveal"],
  });
  return layout.checks.flatMap((check, sortedIndex) => {
    const mountFrame = 70 + sortedIndex * 18;
    const mountedPoses = timeline.filter((pose) => {
      return pose.frame >= mountFrame && pose.unfold > 0;
    });
    if (mountedPoses.length === 0) {
      return [];
    }
    const cell = layout.cells.find(propEq("id", check.cellId));
    if (!cell) {
      return [];
    }
    const baseSlot: SingleLineTextSlot = {
      ...getStockRawSlot(theme, {
        item: OBSERVATION_GAPS_ITEM,
        slotId: `fieldChecks.${check.key - 1}.badge`,
        fieldPath: ["fieldChecks", check.key - 1, "id"],
        text: String(check.key),
        x: check.x + 8,
        y: check.y + 4,
        width: Math.max(0.01, cell.x + cell.width - (check.x + 8)),
        roleName: "data",
      }),
      ...diagnostic,
    };
    return [
      _clearCellSlot(
        baseSlot,
        cell,
        _getTileCanvasBounds(mountedPoses),
        tileObstacles,
      ),
    ];
  });
}

/** Declares all cell label/value and in-tile point-check badge text slots. */
export function getObservationTileSlots(
  options: Readonly<TileSlotsOptions>,
): TextSlot[] {
  const tileObstacles = getObservationTileInnerObstacles(
    options.layout.checks,
    options.timeline,
    options.metrics,
  );
  return [
    ..._getCellCopySlots(options, tileObstacles),
    ..._getCheckBadgeSlots(options, tileObstacles),
  ];
}
