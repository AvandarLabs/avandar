import {
  SCHOOL_LUNCH_UNIT_HALF_STROKE,
  getSchoolLunchLearnerX,
  type SchoolLunchFramePose,
  type SchoolLunchThemeMetrics,
} from "../SchoolLunchTrayCompositionTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SchoolLunchTrayComposition.schema";

type FoodSymbolKind = Input["plannedComponents"][number]["symbol"];

type FoodSymbolLocalSpan = Readonly<{
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  leftMiter?: number;
  rightMiter?: number;
  bottomMiter?: number;
}>;

type CompartmentObstacleOptions = {
  input: Input;
  learnerIndex: number;
  pose: SchoolLunchFramePose;
  metrics: SchoolLunchThemeMetrics;
};

const OUTER_TABLE_BOX: StockObstacleBox = {
  xMin: 30 - SCHOOL_LUNCH_UNIT_HALF_STROKE,
  xMax: 930 + SCHOOL_LUNCH_UNIT_HALF_STROKE,
  yMin: 208 - SCHOOL_LUNCH_UNIT_HALF_STROKE,
  yMax: 512 + SCHOOL_LUNCH_UNIT_HALF_STROKE,
};

const PERSON_SCALE = 32 / 48;

/**
 * Exact local extents of each `FoodSymbol` outline before stroke expansion,
 * including Bezier extrema and SVG miter outsets for vegetables and cup.
 */
const FOOD_SYMBOL_SPANS: Record<FoodSymbolKind, FoodSymbolLocalSpan> = {
  grain: { xMin: -7, xMax: 7, yMin: -8, yMax: 8 },
  beans: { xMin: -9, xMax: 9, yMin: -7.125, yMax: 10 },
  fruit: { xMin: -8, xMax: 8, yMin: -12.167, yMax: 8 },
  vegetables: {
    xMin: -8,
    xMax: 8,
    yMin: -10,
    yMax: 10,
    leftMiter: 1.219,
    rightMiter: 1.219,
    bottomMiter: Math.hypot(8, 12) / 8,
  },
  cup: { xMin: -7, xMax: 81 / 7, yMin: -9, yMax: 9, leftMiter: 1.118 },
};

function _getFoodSymbolBox(
  symbol: FoodSymbolKind,
  centerX: number,
  centerY: number,
  halfStroke: number,
): StockObstacleBox {
  const span = FOOD_SYMBOL_SPANS[symbol];
  return {
    xMin: centerX + span.xMin - halfStroke * (span.leftMiter ?? 1),
    xMax: centerX + span.xMax + halfStroke * (span.rightMiter ?? 1),
    yMin: centerY + span.yMin - halfStroke,
    yMax: centerY + span.yMax + halfStroke * (span.bottomMiter ?? 1),
  };
}

function _getPersonGlyphBox(
  centerX: number,
  centerY: number,
  personHalfStroke: number,
): StockObstacleBox {
  const halfX = (10 + personHalfStroke) * PERSON_SCALE;
  return {
    xMin: centerX - halfX,
    xMax: centerX + halfX,
    yMin: centerY - (21 + personHalfStroke) * PERSON_SCALE,
    yMax: centerY + (25 + personHalfStroke) * PERSON_SCALE,
  };
}

function _getUtensilBoxes(
  centerX: number,
  centerY: number,
  metrics: Readonly<SchoolLunchThemeMetrics>,
): StockObstacleBox[] {
  return [
    {
      xMin: centerX - 12 - metrics.defaultHalfStroke,
      xMax: centerX + 12 + metrics.defaultHalfStroke,
      yMin: centerY - metrics.defaultHalfStroke,
      yMax: centerY + 10 + metrics.defaultHalfStroke,
    },
    {
      xMin: centerX - metrics.emphasisHalfStroke,
      xMax: centerX + metrics.emphasisHalfStroke,
      yMin: centerY + 10,
      yMax: centerY + 28,
    },
  ];
}

function _getTrayCompartmentBoxes(
  input: Readonly<Input>,
  pose: Readonly<SchoolLunchFramePose>,
  metrics: Readonly<SchoolLunchThemeMetrics>,
): StockObstacleBox[] {
  const count = input.learners.length;
  return input.learners.flatMap((learner, learnerIndex) => {
    const learnerX = getSchoolLunchLearnerX(learnerIndex, count);
    const tray = input.trays.find((candidate) => {
      return candidate.learnerId === learner.id;
    });
    const servedIds = new Set(tray?.componentIds ?? []);
    return input.plannedComponents.map((component, componentIndex) => {
      const isServed = servedIds.has(component.id);
      const halfStroke =
        !isServed && input.emphasizeMissingComponents
          ? pose.emphasisHalfStroke
          : metrics.hairlineHalfStroke;
      const top = pose.trayY + componentIndex * 72;
      return {
        xMin: learnerX - 65 - halfStroke,
        xMax: learnerX + 65 + halfStroke,
        yMin: top - halfStroke,
        yMax: top + 70 + halfStroke,
      };
    });
  });
}

/** Collects static legend food symbols, person icons, table, and trays. */
export function getSchoolLunchStaticObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<SchoolLunchFramePose>,
  metrics: Readonly<SchoolLunchThemeMetrics>,
): StockObstacleBox[] {
  const legendSymbols = input.plannedComponents.map((component, index) => {
    return _getFoodSymbolBox(
      component.symbol,
      48 + index * 220 + 12,
      74,
      metrics.foodHalfStroke,
    );
  });
  const learnerCount = input.learners.length;
  const people = input.learners.map((_learner, index) => {
    return _getPersonGlyphBox(
      getSchoolLunchLearnerX(index, learnerCount),
      190,
      metrics.personHalfStroke,
    );
  });
  return [
    OUTER_TABLE_BOX,
    ...legendSymbols,
    ...people,
    ..._getTrayCompartmentBoxes(input, pose, metrics),
  ];
}

/**
 * Collects served food and ladle obstacles inside one learner's tray column
 * in settled tray coordinates at `pose`.
 */
export function getSchoolLunchCompartmentObstaclesForPose(
  options: Readonly<CompartmentObstacleOptions>,
): StockObstacleBox[] {
  const { input, learnerIndex, pose, metrics } = options;
  const learner = input.learners[learnerIndex];
  const learnerX = getSchoolLunchLearnerX(learnerIndex, input.learners.length);
  const tray = input.trays.find((candidate) => {
    return candidate.learnerId === learner.id;
  });
  const servedIds = new Set(tray?.componentIds ?? []);
  return input.plannedComponents.flatMap((component, componentIndex) => {
    if (!servedIds.has(component.id)) {
      return [];
    }
    const foodX = learnerX - 50;
    const foodY =
      pose.trayY + componentIndex * 72 + pose.foodYs[componentIndex];
    return [
      ...(pose.foodMounted[componentIndex]
        ? [
            _getFoodSymbolBox(
              component.symbol,
              foodX,
              foodY,
              metrics.foodHalfStroke,
            ),
          ]
        : []),
      ...(pose.utensilVisible[componentIndex]
        ? _getUtensilBoxes(foodX, foodY, metrics)
        : []),
    ];
  });
}
