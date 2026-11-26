import { propEq } from "@avandar/utils";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
} from "../../../primitives/stockTextSlots";
import {
  OBSERVATION_GAPS_ITEM,
  OBSERVATION_UNIT_HALF_STROKE,
  type ObservationFramePose,
} from "../EnvironmentalObservationGapsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { makeObservationLayoutFromInput } from "../makeObservationLayoutFromInput";

type TileSlotsOptions = {
  layout: ReturnType<typeof makeObservationLayoutFromInput>;
  theme: ResolvedVideoTheme;
  timeline: readonly ObservationFramePose[];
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

function _getInnerCellBounds(
  cell: Readonly<{ x: number; y: number; width: number; height: number }>,
  canvasBounds: Readonly<StockTextRectangle>,
): StockTextRectangle {
  const half = OBSERVATION_UNIT_HALF_STROKE;
  return getIntersectedStockBounds(
    {
      x: cell.x + half,
      y: cell.y + half,
      width: Math.max(0.01, cell.width - half * 2),
      height: Math.max(0.01, cell.height - half * 2),
    },
    canvasBounds,
  );
}

function _getCellCopySlots(
  options: Readonly<TileSlotsOptions>,
): WrappedTextSlot[] {
  const { layout, theme, timeline } = options;
  const visiblePoses = timeline.filter((pose) => {
    return pose.unfold > 0;
  });
  const canvasBounds = _getTileCanvasBounds(visiblePoses);
  return layout.cells.flatMap((cell, index) => {
    const availableBounds = _getInnerCellBounds(cell, canvasBounds);
    const labelSlot: WrappedTextSlot = {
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
      availableBounds,
    };
    const valueSlot: WrappedTextSlot = {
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
      availableBounds,
    };
    return [labelSlot, valueSlot];
  });
}

function _getCheckBadgeSlots(
  options: Readonly<TileSlotsOptions>,
): SingleLineTextSlot[] {
  const { layout, theme, timeline } = options;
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
    return [
      getStockRawSlot(theme, {
        item: OBSERVATION_GAPS_ITEM,
        slotId: `fieldChecks.${check.key - 1}.badge`,
        fieldPath: ["fieldChecks", check.key - 1, "id"],
        text: String(check.key),
        x: check.x + 8,
        y: check.y + 4,
        width: Math.max(0.01, cell.x + cell.width - (check.x + 8)),
        roleName: "data",
        availableBounds: _getInnerCellBounds(
          cell,
          _getTileCanvasBounds(mountedPoses),
        ),
      }),
    ];
  });
}

/** Declares all cell label/value and in-tile point-check badge text slots. */
export function getObservationTileSlots(
  options: Readonly<TileSlotsOptions>,
): TextSlot[] {
  return [..._getCellCopySlots(options), ..._getCheckBadgeSlots(options)];
}
