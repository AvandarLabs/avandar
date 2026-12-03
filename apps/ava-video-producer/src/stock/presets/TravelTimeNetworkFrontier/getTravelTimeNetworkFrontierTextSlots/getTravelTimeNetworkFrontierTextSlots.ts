import { prop } from "@avandar/utils";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createTravelFrontierNeighbor,
  getTravelFrontierSlotDiagnostic,
  getTravelFrontierThemeMetrics,
  getTravelFrontierTimelineFromTheme,
  type TravelFrontierFramePose,
  type TravelFrontierMotionKind,
  type TravelFrontierSlotDiagnostic,
  type TravelFrontierTextEffectField,
  type TravelFrontierThemeMetrics,
} from "../TravelTimeNetworkFrontierTextGeometry";
import {
  clearTravelFrontierObstacleBands,
  doesTravelFrontierCategoryContribute,
  doesTravelFrontierMotionStrictlyTighten,
  type TravelFrontierObstacle,
} from "./clearTravelFrontierObstacleBands";
import { getTravelFrontierClearanceRelations } from "./getTravelFrontierClearanceRelations";
import {
  getTravelFrontierLedgerAndRoadSlots,
  type TravelFrontierBaseSlotEntry,
} from "./getTravelFrontierLedgerAndRoadSlots";
import {
  getTravelFrontierLaterMarkerObstacles,
  getTravelFrontierObstaclesForPoses,
} from "./getTravelFrontierObstacles";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../TravelTimeNetworkFrontier.schema";

type FrontierClearContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  metrics: TravelFrontierThemeMetrics;
  timeline: readonly TravelFrontierFramePose[];
  allMapObstacles: readonly TravelFrontierObstacle[];
  roadObstaclesByIndex: ReadonlyArray<readonly TravelFrontierObstacle[]>;
  metaById: ReadonlyMap<string, Omit<TravelFrontierBaseSlotEntry, "slot">>;
};

const MOTION_ORDER: readonly TravelFrontierMotionKind[] = ["reveal", "travel"];

function _getSlotBands(slot: Readonly<TextSlot>): StockSlotLineBox[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

function _getMarkerInnerBounds(
  slot: Readonly<TextSlot>,
  node: Readonly<Input["nodes"][number]>,
  defaultHalf: number,
): StockTextRectangle {
  const centerX = 48 + node.x * 4;
  const centerY = 150 + node.y * 3.4;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: 20,
    height: 20,
    radius: 10,
    stroke: defaultHalf,
    top: centerY - 10,
  });
  return {
    x: centerX - 10 + defaultHalf + inset,
    y: centerY - 10 + defaultHalf,
    width: Math.max(0.01, 20 - (defaultHalf + inset) * 2),
    height: Math.max(0.01, 20 - defaultHalf * 2),
  };
}

function _getTextEffectRole(
  theme: ResolvedVideoTheme,
  field: TravelFrontierTextEffectField | undefined,
): ResolvedTypeStyle | undefined {
  if (field === "text.graphic.data") {
    return theme.semantic.text.graphic.data;
  }
  if (field === "text.graphic.value") {
    return theme.semantic.text.graphic.value;
  }
  return undefined;
}

function _getTighteningMotions(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly TravelFrontierObstacle[],
): TravelFrontierMotionKind[] {
  return MOTION_ORDER.filter((motionKind) => {
    const withoutKind = clearTravelFrontierObstacleBands(
      bands,
      baseRect,
      obstacles.filter((obstacle) => {
        return obstacle.motions.every((motion) => {
          return motion !== motionKind;
        });
      }),
    );
    return doesTravelFrontierMotionStrictlyTighten(withoutKind, allRect);
  });
}

function _getDifferentialDiagnostic(
  slot: Readonly<TextSlot>,
  meta: Readonly<Omit<TravelFrontierBaseSlotEntry, "slot">> | undefined,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly TravelFrontierObstacle[],
): TravelFrontierSlotDiagnostic | undefined {
  const shapeRect = clearTravelFrontierObstacleBands(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.kind === "shape";
    }),
  );
  const shapeContributes =
    meta?.markerIndex !== undefined ||
    doesTravelFrontierCategoryContribute(baseRect, allRect, shapeRect);
  const motionKinds = _getTighteningMotions(
    bands,
    baseRect,
    allRect,
    obstacles,
  );
  return getTravelFrontierSlotDiagnostic({
    theme,
    shapeNeighbor: shapeContributes
      ? createTravelFrontierNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createTravelFrontierNeighbor(
            slot.slotId,
            `motion.${motionKinds[0]}.easing`,
          )
        : undefined,
    textEffectRole: _getTextEffectRole(theme, meta?.textEffectField),
    textEffectField: meta?.textEffectField,
  });
}

function _getSlotObstacles(
  meta: Readonly<Omit<TravelFrontierBaseSlotEntry, "slot">> | undefined,
  context: Readonly<FrontierClearContext>,
): readonly TravelFrontierObstacle[] {
  if (meta?.markerIndex !== undefined) {
    return getTravelFrontierLaterMarkerObstacles(
      context.input,
      meta.markerIndex,
      context.metrics,
    );
  }
  return meta?.roadIndex !== undefined
    ? context.roadObstaclesByIndex[meta.roadIndex]
    : context.allMapObstacles;
}

function _clearFrontierSlot(
  slot: Readonly<TextSlot>,
  context: Readonly<FrontierClearContext>,
): TextSlot {
  const meta = context.metaById.get(slot.slotId);
  const initialRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const baseRect =
    meta?.markerIndex !== undefined
      ? getIntersectedStockBounds(
          initialRect,
          _getMarkerInnerBounds(
            slot,
            context.input.nodes[meta.markerIndex],
            context.metrics.defaultHalf,
          ),
        )
      : initialRect;
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const obstacles = _getSlotObstacles(meta, context);
  const bands = _getSlotBands(slot);
  const allRect = clearTravelFrontierObstacleBands(bands, baseRect, obstacles);
  const diagnostic = _getDifferentialDiagnostic(
    slot,
    meta,
    context.theme,
    bands,
    baseRect,
    allRect,
    obstacles,
  );
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}

function _createClearContext(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  entries: readonly TravelFrontierBaseSlotEntry[],
): FrontierClearContext {
  const metrics = getTravelFrontierThemeMetrics(theme);
  const timeline = getTravelFrontierTimelineFromTheme(input, theme);
  const allMapObstacles = getTravelFrontierObstaclesForPoses(
    input,
    timeline,
    metrics,
  );
  const roadObstaclesByIndex = input.roads.map((_road, index) => {
    return getTravelFrontierObstaclesForPoses(
      input,
      timeline.filter((pose) => {
        return pose.roadOpacity[index] > 0;
      }),
      metrics,
    );
  });
  return {
    input,
    theme,
    metrics,
    timeline,
    allMapObstacles,
    roadObstaclesByIndex,
    metaById: new Map(
      entries.map(({ slot, markerIndex, roadIndex, textEffectField }) => {
        return [slot.slotId, { markerIndex, roadIndex, textEffectField }];
      }),
    ),
  };
}

/**
 * Declares all header, marker, destination ledger, and optional road cost
 * text slots for `travel-time-network-frontier`.
 */
export function getTravelTimeNetworkFrontierTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const entries = getTravelFrontierLedgerAndRoadSlots(input, theme);
  const context = _createClearContext(input, theme, entries);
  return withStockTextClearance(
    entries.map(prop("slot")),
    getTravelFrontierClearanceRelations(input),
  ).map((slot) => {
    return _clearFrontierSlot(slot, context);
  });
}
