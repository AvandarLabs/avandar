import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import { makePublicCellsFromInput } from "../makePublicCellsFromInput";
import {
  MINIMUM_COUNT_CELL_SIZE,
  MINIMUM_COUNT_ITEM,
  createMinimumCountNeighbor,
  getMinimumCountNativeValueRole,
  getMinimumCountSlotDiagnostic,
  getPublicTileOrigin,
  type MinimumCountFramePose,
  type MinimumCountObstacle,
  type MinimumCountSlotDiagnostic,
  type MinimumCountThemeMetrics,
} from "../MinimumCountMapSuppressionTextGeometry";
import {
  clearMinimumCountObstacleBands,
  doesMinimumCountCategoryContribute,
  shiftMinimumCountObstacles,
} from "./clearMinimumCountObstacleBands";
import { getMinimumCountShutterObstaclesAtFrame } from "./getMinimumCountObstacles";
import {
  createMinimumCountPeerObstaclesAtFrame,
  createMinimumCountPeerPaintMap,
  createMinimumCountSettledBounds,
  createMinimumCountStaticTextObstacles,
} from "./getMinimumCountReleasedBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../MinimumCountMapSuppression.schema";

type ClearReleasedOptions = Readonly<{
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  metrics: Readonly<MinimumCountThemeMetrics>;
  timeline: readonly MinimumCountFramePose[];
  allSlots: readonly TextSlot[];
}>;

type TravelPassOptions = Readonly<{
  base: Readonly<SingleLineTextSlot>;
  settled: Readonly<StockTextRectangle>;
  timeline: readonly MinimumCountFramePose[];
  cellIndex: number;
  staticTextObstacles: readonly MinimumCountObstacle[];
  peerPaints: ReadonlyMap<number, Readonly<StockTextRectangle>>;
  predicate: (obstacle: MinimumCountObstacle) => boolean;
}>;

type ReleasedDiagCheck = Readonly<{
  cell: ReturnType<typeof makePublicCellsFromInput>[number];
  theme: ResolvedVideoTheme;
  poseBase: StockTextRectangle;
  allRect: StockTextRectangle;
  passOptions: Omit<TravelPassOptions, "predicate">;
}>;

function _getPoseCanvasBase(
  base: Readonly<SingleLineTextSlot>,
  settled: Readonly<StockTextRectangle>,
  timeline: readonly MinimumCountFramePose[],
  cellIndex: number,
): StockTextRectangle {
  return timeline.reduce<StockTextRectangle>((current, framePose) => {
    const tokenPose = framePose.releasedTokens.find((candidate) => {
      return candidate.index === cellIndex;
    });
    if (!tokenPose || tokenPose.opacity <= 0) {
      return current;
    }
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x - (tokenPose.x - base.x),
      y: STOCK_TEXT_CANVAS.y - (tokenPose.y - base.y),
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, settled);
}

function _clearOneTravelPose(
  current: Readonly<StockTextRectangle>,
  framePose: Readonly<MinimumCountFramePose>,
  bands: readonly StockSlotLineBox[],
  filteredStatic: readonly MinimumCountObstacle[],
  options: TravelPassOptions,
): StockTextRectangle {
  const tokenPose = framePose.releasedTokens.find((candidate) => {
    return candidate.index === options.cellIndex;
  });
  if (!tokenPose || tokenPose.opacity <= 0) {
    return current;
  }
  const deltaX = tokenPose.x - options.base.x;
  const deltaY = tokenPose.y - options.base.y;
  const poseCanvas = getIntersectedStockBounds(options.settled, {
    x: STOCK_TEXT_CANVAS.x - deltaX,
    y: STOCK_TEXT_CANVAS.y - deltaY,
    width: STOCK_TEXT_CANVAS.width,
    height: STOCK_TEXT_CANVAS.height,
  });
  const frameObstacles = [
    ...filteredStatic,
    ...createMinimumCountPeerObstaclesAtFrame(
      framePose,
      options.cellIndex,
      options.peerPaints,
    ).filter(options.predicate),
    ...getMinimumCountShutterObstaclesAtFrame(framePose).filter(
      options.predicate,
    ),
  ];
  return getIntersectedStockBounds(
    current,
    clearMinimumCountObstacleBands(
      bands,
      poseCanvas,
      shiftMinimumCountObstacles(frameObstacles, -deltaX, -deltaY),
    ),
  );
}

function _clearAcrossTravelPoses(
  options: TravelPassOptions,
): StockTextRectangle {
  const paint = getStockTextPaint(options.base);
  const bands = paint ? [paint] : [];
  const filteredStatic = options.staticTextObstacles.filter(options.predicate);
  return options.timeline.reduce<StockTextRectangle>((current, framePose) => {
    return _clearOneTravelPose(
      current,
      framePose,
      bands,
      filteredStatic,
      options,
    );
  }, options.settled);
}

function _getReleasedDiagnostic(
  check: ReleasedDiagCheck,
): MinimumCountSlotDiagnostic | undefined {
  const { cell, theme, poseBase, allRect, passOptions } = check;
  const matches = (predicate: (item: MinimumCountObstacle) => boolean) => {
    return doesMinimumCountCategoryContribute(
      poseBase,
      allRect,
      _clearAcrossTravelPoses({ ...passOptions, predicate }),
    );
  };
  const hasShutterShape =
    theme.semantic.sketch.shape.roughness > 0 &&
    matches((item) => {
      return item.kind === "shape";
    });
  const hasShutterReveal = matches((item) => {
    return item.motion === "reveal";
  });
  const hasShape = cell.status === "zero" || hasShutterShape;
  const motionKinds: Array<"travel" | "reveal"> = hasShutterReveal
    ? ["travel", "reveal"]
    : ["travel"];
  return getMinimumCountSlotDiagnostic({
    theme,
    boxNeighbor: createMinimumCountNeighbor(
      `cells.${cell.index}.public.frame`,
      "sketch.box",
    ),
    shapeNeighbor: hasShape
      ? createMinimumCountNeighbor(
          cell.status === "zero"
            ? `cells.${cell.index}.public.symbol`
            : "local.shutters",
          "sketch.shape",
        )
      : undefined,
    motionKinds,
    motionNeighbor: createMinimumCountNeighbor(
      `cells.${cell.index}.public.count.travel`,
      "motion.travel.easing",
    ),
  });
}

function _clearOneReleasedSlot(
  base: Readonly<SingleLineTextSlot>,
  options: ClearReleasedOptions,
  peerPaints: ReadonlyMap<number, Readonly<StockTextRectangle>>,
): SingleLineTextSlot {
  const match = base.slotId.match(/^cells\.(\d+)\.public\.count$/);
  const cellIndex = match ? Number(match[1]) : 0;
  const cell = makePublicCellsFromInput(options.input)[cellIndex];
  const settled = createMinimumCountSettledBounds(
    base,
    getPublicTileOrigin(cellIndex),
    cell.status,
    options.metrics.cellCornerRadius,
  );
  const passOptions: Omit<TravelPassOptions, "predicate"> = {
    base,
    settled,
    timeline: options.timeline,
    cellIndex,
    staticTextObstacles: createMinimumCountStaticTextObstacles(
      options.allSlots,
      cellIndex,
    ),
    peerPaints,
  };
  const allRect = _clearAcrossTravelPoses({
    ...passOptions,
    predicate: () => {
      return true;
    },
  });
  return {
    ...base,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ..._getReleasedDiagnostic({
      cell,
      theme: options.theme,
      poseBase: _getPoseCanvasBase(base, settled, options.timeline, cellIndex),
      allRect,
      passOptions,
    }),
  };
}

/** Creates base traveling released count slots before text clearance. */
export function getMinimumCountReleasedBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot[] {
  const role = getMinimumCountNativeValueRole(theme);
  return makePublicCellsFromInput(input).flatMap((cell) => {
    if (cell.value === undefined) {
      return [];
    }
    const origin = getPublicTileOrigin(cell.index);
    return [
      {
        item: MINIMUM_COUNT_ITEM,
        slotId: `cells.${cell.index}.public.count`,
        fieldPath: ["cells", cell.index, "count"],
        tokenPath: "text.graphic.value",
        text: String(cell.value),
        role,
        fontSize: role.fontSize,
        x: origin.x + 85,
        y: origin.y + 78,
        width: MINIMUM_COUNT_CELL_SIZE.width,
        anchor: "middle",
        policy: "single-line",
        classicValidation: { policy: "unbounded" },
        availableBounds: STOCK_TEXT_CANVAS,
      },
    ];
  });
}

/**
 * Clears post-text-clearance traveling released count slots against settled
 * tiles, zero circles, shutters, and non-owning text across all visible poses.
 */
export function clearMinimumCountReleasedSlots(
  options: ClearReleasedOptions,
): SingleLineTextSlot[] {
  const releasedSlots = options.allSlots.filter(
    (slot): slot is SingleLineTextSlot => {
      return (
        slot.policy === "single-line" && slot.slotId.endsWith(".public.count")
      );
    },
  );
  const peerPaints = createMinimumCountPeerPaintMap(releasedSlots);
  return releasedSlots.map((base) => {
    return _clearOneReleasedSlot(base, options, peerPaints);
  });
}
