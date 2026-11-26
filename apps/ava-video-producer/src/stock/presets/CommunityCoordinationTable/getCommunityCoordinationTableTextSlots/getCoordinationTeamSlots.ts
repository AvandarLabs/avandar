import { propEq } from "@avandar/utils";
import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  getStockRawSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  COORDINATION_ITEM,
  COORDINATION_UNIT_HALF_STROKE,
  createCoordinationNeighbor,
  getCoordinationSlotDiagnostic,
  type CoordinationThemeMetrics,
} from "../CommunityCoordinationTableTextGeometry";
import { getCoordinationOrdinalSlot } from "./getCoordinationOrdinalSlot";
import {
  getCoordinationCircleInnerBounds,
  type CoordinationSlotContext,
} from "./getCoordinationPlaceSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CommunityCoordinationTable.schema";

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _buildAssignmentKeySlot(
  theme: ResolvedVideoTheme,
  slotId: string,
  index: number,
  placeIndex: number,
  rowY: number,
): SingleLineTextSlot {
  const base = getStockRawSlot(theme, {
    item: COORDINATION_ITEM,
    slotId,
    fieldPath: ["teams", index],
    text: String.fromCharCode(65 + placeIndex),
    x: 642,
    y: rowY + 47,
    width: 18,
    anchor: "middle",
    nativeAttributes: true,
  });
  const bounds = getCoordinationCircleInnerBounds(
    base,
    642,
    rowY + 43,
    9,
    COORDINATION_UNIT_HALF_STROKE,
  );
  return {
    ...base,
    width: bounds.width,
    availableBounds: bounds,
    ...getCoordinationSlotDiagnostic({
      theme,
      shapeNeighbor: createCoordinationNeighbor(
        `teams.${index}.assignmentCircle`,
        "sketch.shape",
      ),
    }),
  };
}

function _getLegendBounds(
  base: SingleLineTextSlot,
  radius: number,
  rowY: number,
): StockTextRectangle {
  const unit = COORDINATION_UNIT_HALF_STROKE;
  const totalInset =
    unit +
    getRoundedRectInsetFromTextSlot({
      slot: base,
      width: 16,
      height: 18,
      radius,
      stroke: unit,
      top: rowY - 14,
    });
  return {
    x: 634 + totalInset,
    y: rowY - 14 + unit,
    width: Math.max(0.01, 16 - totalInset * 2),
    height: Math.max(0.01, 18 - unit * 2),
  };
}

function _buildTeamLegendKeySlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<CoordinationThemeMetrics>,
  index: number,
  rowY: number,
): SingleLineTextSlot {
  const base = getStockRawSlot(theme, {
    item: COORDINATION_ITEM,
    slotId: `teams.${index}.legendKey`,
    fieldPath: ["teams", index],
    text: String(index + 1),
    x: 642,
    y: rowY,
    width: 16,
    anchor: "middle",
    nativeAttributes: true,
  });
  const radius = input.markerStyle === "flags" ? 0 : metrics.chipRadius;
  const bounds = _getLegendBounds(base, radius, rowY);
  return {
    ...base,
    width: bounds.width,
    availableBounds: bounds,
    ...getCoordinationSlotDiagnostic({
      theme,
      boxNeighbor: createCoordinationNeighbor(
        `teams.${index}.legendMarker`,
        "sketch.box",
      ),
    }),
  };
}

function _buildRailLabelSlot(
  context: Readonly<CoordinationSlotContext>,
  field: "label" | "serviceLabel",
  text: string,
  index: number,
  y: number,
  railObstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const { theme } = context;
  const base = getStockLabelSlot(
    theme,
    COORDINATION_ITEM,
    ["teams", index, field],
    text,
    660,
    y,
    260,
    12,
    3,
  );
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: CANVAS_EDGES,
      obstacles: railObstacles,
    }),
    ...getCoordinationSlotDiagnostic({
      theme,
      boxNeighbor: createCoordinationNeighbor(
        `teams.${index}.legendMarker`,
        "sketch.box",
      ),
      shapeNeighbor: createCoordinationNeighbor(
        field === "label"
          ? `teams.${index}.assignmentConnector`
          : `teams.${index}.assignmentCircle`,
        "sketch.shape",
      ),
    }),
  };
}

function _buildAssignmentKeys(
  context: Readonly<CoordinationSlotContext>,
  team: Readonly<Input["teams"][number]>,
  index: number,
  rowY: number,
): SingleLineTextSlot[] {
  const { input, theme } = context;
  const agreed = input.places.findIndex(propEq("id", team.agreedPlaceId));
  const initial = input.places.findIndex(propEq("id", team.initialPlaceId));
  const initialKey =
    team.initialPlaceId !== team.agreedPlaceId
      ? [
          _buildAssignmentKeySlot(
            theme,
            `teams.${index}.initialAssignmentKey`,
            index,
            initial,
            rowY,
          ),
        ]
      : [];
  return [
    ...initialKey,
    _buildAssignmentKeySlot(
      theme,
      `teams.${index}.assignmentKey`,
      index,
      agreed,
      rowY,
    ),
  ];
}

function _buildOneTeamSlots(
  context: Readonly<CoordinationSlotContext>,
  team: Readonly<Input["teams"][number]>,
  index: number,
  railObstacles: readonly StockObstacleBox[],
): TextSlot[] {
  const { input, theme, metrics } = context;
  const rowY = 130 + 100 * index;
  return [
    _buildTeamLegendKeySlot(input, theme, metrics, index, rowY),
    ..._buildAssignmentKeys(context, team, index, rowY),
    _buildRailLabelSlot(
      context,
      "label",
      team.label,
      index,
      rowY,
      railObstacles,
    ),
    _buildRailLabelSlot(
      context,
      "serviceLabel",
      team.serviceLabel,
      index,
      rowY + 47,
      railObstacles,
    ),
    getCoordinationOrdinalSlot(context, index),
  ];
}

/** Declares team legend, assignment, rail-label, and map-ordinal slots. */
export function getCoordinationTeamSlots(
  context: Readonly<CoordinationSlotContext>,
): TextSlot[] {
  const { input, obstacles } = context;
  const railObstacles: StockObstacleBox[] = [
    obstacles.tableSurface,
    ...obstacles.teamLegendMarkers,
    ...obstacles.teamAssignmentShapes,
    ...obstacles.openPlaceCircles,
  ];
  return input.teams.flatMap((team, index) => {
    return _buildOneTeamSlots(context, team, index, railObstacles);
  });
}
