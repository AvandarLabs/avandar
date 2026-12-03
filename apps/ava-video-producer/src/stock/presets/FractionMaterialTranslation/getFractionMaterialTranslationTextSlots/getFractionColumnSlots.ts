import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  FRACTION_MATERIAL_ITEM,
  createFractionNeighbor,
  getFractionDeskRange,
  getFractionSlotDiagnostic,
  type FractionFramePose,
  type FractionSlotDiagnostic,
  type FractionThemeMetrics,
} from "../FractionMaterialTranslationTextGeometry";
import { shiftFractionObstacleBoxes } from "./fractionShapeHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../FractionMaterialTranslation.schema";

/** Shared theme, timeline, and pose-obstacle context for Fraction slots. */
export type FractionBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly FractionFramePose[];
  metrics: FractionThemeMetrics;
  obstaclesByPose: ReadonlyArray<readonly StockObstacleBox[]>;
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _paintBox(slot: WrappedTextSlot): StockObstacleBox | undefined {
  const paint = getStockTextPaint(slot);
  return paint
    ? {
        xMin: paint.xMin,
        xMax: paint.xMax,
        yMin: paint.yMin,
        yMax: paint.yMax,
      }
    : undefined;
}

function _getColumnDiagnostic(
  theme: ResolvedVideoTheme,
  index: number,
  hasBox: boolean,
): FractionSlotDiagnostic | undefined {
  return getFractionSlotDiagnostic({
    theme,
    ...(hasBox
      ? {
          boxNeighbor: createFractionNeighbor(
            `representations.${index}.material`,
            "sketch.box",
          ),
        }
      : {}),
    shapeNeighbor: createFractionNeighbor(
      `representations.${index}.surface`,
      "sketch.shape",
    ),
    motionKinds: ["travel", "reveal"],
    motionNeighbor: createFractionNeighbor(
      "representations.motion",
      "motion.travel.easing",
    ),
  });
}

function _getPeerBoxesAtPose(
  peerPaints: ReadonlyArray<{
    peerIndex: number;
    peerInitialX: number;
    paint: StockObstacleBox | undefined;
  }>,
  pose: Readonly<FractionFramePose>,
  selfIndex: number,
): StockObstacleBox[] {
  return peerPaints.flatMap(({ peerIndex, peerInitialX, paint }) => {
    if (peerIndex === selfIndex || !paint) {
      return [];
    }
    const peerDelta = pose.deskXs[peerIndex] - peerInitialX;
    return shiftFractionObstacleBoxes([paint], -peerDelta);
  });
}

function _getMovingDeskBounds(
  baseSlot: WrappedTextSlot,
  index: number,
  peerBases: readonly WrappedTextSlot[],
  context: Readonly<FractionBuildContext>,
): StockTextRectangle {
  const { input, timeline, obstaclesByPose } = context;
  const count = input.representations.length;
  const { initialX } = getFractionDeskRange(count, index);
  const bands = getStockSlotLineBounds(baseSlot);
  const peerPaints = peerBases.map((peer, peerIndex) => {
    return {
      peerIndex,
      peerInitialX: getFractionDeskRange(count, peerIndex).initialX,
      paint: _paintBox(peer),
    };
  });
  return timeline.reduce<StockTextRectangle>(
    (currentBounds, pose, poseIndex) => {
      const deltaX = pose.deskXs[index] - initialX;
      const poseCanvas: StockTextRectangle = {
        ...STOCK_TEXT_CANVAS,
        x: STOCK_TEXT_CANVAS.x - deltaX,
      };
      const peerBoxes = _getPeerBoxesAtPose(peerPaints, pose, index);
      const cleared = getBoundsClearedOfObstacles({
        bands,
        initial: CANVAS_EDGES,
        obstacles: shiftFractionObstacleBoxes(
          [...obstaclesByPose[poseIndex], ...peerBoxes],
          deltaX,
        ),
      });
      return getIntersectedStockBounds(
        currentBounds,
        getIntersectedStockBounds(cleared, poseCanvas),
      );
    },
    STOCK_TEXT_CANVAS,
  );
}

/** Declares fixed learner labels above each fraction representation. */
export function getFractionLearnerSlots(
  context: Readonly<FractionBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, obstaclesByPose } = context;
  const count = input.representations.length;
  const allObstacles = obstaclesByPose.flat();
  return input.representations.map((representation, index) => {
    const { initialX } = getFractionDeskRange(count, index);
    const baseSlot: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        FRACTION_MATERIAL_ITEM,
        ["representations", index, "learnerLabel"],
        representation.learnerLabel,
        initialX,
        162,
        230,
        14,
        2,
      ),
      anchor: "middle",
    };
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: CANVAS_EDGES,
        obstacles: allObstacles,
      }),
      ..._getColumnDiagnostic(
        theme,
        index,
        representation.material !== "counters",
      ),
    };
  });
}

/** Declares moving material labels below each representation surface. */
export function getFractionMaterialLabelSlots(
  context: Readonly<FractionBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const count = input.representations.length;
  const bases = input.representations.map((representation, index) => {
    const { initialX } = getFractionDeskRange(count, index);
    return {
      ...getStockLabelSlot(
        theme,
        FRACTION_MATERIAL_ITEM,
        ["representations", index, "materialLabel"],
        representation.materialLabel,
        initialX,
        462,
        220,
        14,
        3,
      ),
      anchor: "middle" as const,
    };
  });
  return bases.map((baseSlot, index) => {
    return {
      ...baseSlot,
      availableBounds: _getMovingDeskBounds(baseSlot, index, bases, context),
      ..._getColumnDiagnostic(
        theme,
        index,
        input.representations[index].material !== "counters",
      ),
    };
  });
}

function _getNotationBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const count = input.representations.length;
  const text = `${input.fraction.numerator} / ${input.fraction.denominator}`;
  return input.representations.map((_rep, index) => {
    const { initialX } = getFractionDeskRange(count, index);
    return {
      ...getStockLabelSlot(
        theme,
        FRACTION_MATERIAL_ITEM,
        ["representations", index, "fractionNotation"],
        text,
        initialX,
        540,
        220,
        18,
        1,
      ),
      anchor: "middle" as const,
    };
  });
}

/** Declares optional moving fraction notation labels below each material. */
export function getFractionColumnNotationSlots(
  context: Readonly<FractionBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  if (!input.showFractionNotation) {
    return [];
  }
  const bases = _getNotationBaseSlots(input, theme);
  const travelDiagnostic = getFractionSlotDiagnostic({
    theme,
    motionKinds: ["travel"],
    motionNeighbor: createFractionNeighbor(
      "representations.motion",
      "motion.travel.easing",
    ),
  });
  return bases.map((baseSlot, index) => {
    const representation = input.representations[index];
    const isMaterialBlank = representation.materialLabel.trim().length === 0;
    const slotDiagnostic = isMaterialBlank
      ? _getColumnDiagnostic(
          theme,
          index,
          representation.material !== "counters",
        )
      : travelDiagnostic;
    return {
      ...baseSlot,
      availableBounds: _getMovingDeskBounds(baseSlot, index, bases, context),
      ...slotDiagnostic,
    };
  });
}
