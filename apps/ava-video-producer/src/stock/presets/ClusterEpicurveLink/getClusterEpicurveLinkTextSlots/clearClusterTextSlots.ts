import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  createClusterNeighbor,
  getClusterSlotDiagnostic,
  type ClusterFramePose,
} from "../ClusterEpicurveLinkTextGeometry";
import {
  getClusterGuideObstacles,
  getClusterLiftedPoseObstacles,
  type ClusterObstacle,
} from "./getClusterObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ClusterEpicurveLink.schema";
import type { getCasePositionsFromInput } from "../getCasePositionsFromInput";

type ClearClusterOptions = Readonly<{
  slots: readonly TextSlot[];
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  positions: ReturnType<typeof getCasePositionsFromInput>;
  timeline: readonly ClusterFramePose[];
  staticObstacles: readonly ClusterObstacle[];
}>;

type PreparedClusterObstacles = Readonly<{
  staticObstacles: readonly ClusterObstacle[];
  guideObstacles: readonly StockObstacleBox[];
  poseLiftedObstacles: ReadonlyArray<readonly StockObstacleBox[]>;
}>;

type DiagnosticQuery = Readonly<{
  theme: ResolvedVideoTheme;
  bands: readonly StockObstacleBox[];
  baseRect: Readonly<StockTextRectangle>;
  prepared: PreparedClusterObstacles;
  guideTightens: boolean;
  liftedTightens: boolean;
}>;

const CONTAINED_SLOT_PATTERN = /^cases\.\d+\.(key|segment|lifted)$/;
const LIFTED_SLOT_PATTERN = /^cases\.(\d+)\.lifted$/;

function _createEdgesFromRect(
  rect: Readonly<StockTextRectangle>,
): StockBoundsEdges {
  return {
    left: rect.x,
    top: rect.y,
    right: rect.x + rect.width,
    bottom: rect.y + rect.height,
  };
}

function _boundsMatch(
  first: Readonly<StockTextRectangle>,
  second: Readonly<StockTextRectangle>,
): boolean {
  return (
    Math.abs(first.x - second.x) < 1e-6 &&
    Math.abs(first.y - second.y) < 1e-6 &&
    Math.abs(first.width - second.width) < 1e-6 &&
    Math.abs(first.height - second.height) < 1e-6
  );
}

function _getSlotBands(slot: TextSlot): StockObstacleBox[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

function _clearAcrossLiftedPoses(
  bands: readonly StockObstacleBox[],
  baseRect: Readonly<StockTextRectangle>,
  poseLiftedObstacles: ReadonlyArray<readonly StockObstacleBox[]>,
): StockTextRectangle {
  const initial = _createEdgesFromRect(baseRect);
  return poseLiftedObstacles.reduce<StockTextRectangle>(
    (current, obstacles) => {
      return getIntersectedStockBounds(
        current,
        getBoundsClearedOfObstacles({ bands, initial, obstacles }),
      );
    },
    baseRect,
  );
}

function _doesStaticKindTighten(
  bands: readonly StockObstacleBox[],
  baseRect: Readonly<StockTextRectangle>,
  staticObstacles: readonly ClusterObstacle[],
  kind: ClusterObstacle["kind"],
): boolean {
  const initial = _createEdgesFromRect(baseRect);
  return !_boundsMatch(
    baseRect,
    getBoundsClearedOfObstacles({
      bands,
      initial,
      obstacles: staticObstacles.filter((obstacle) => {
        return obstacle.kind === kind;
      }),
    }),
  );
}

function _prepareClusterObstacles(
  options: ClearClusterOptions,
): PreparedClusterObstacles {
  const liftedPaints = new Map<number, StockObstacleBox>();
  options.slots.forEach((slot) => {
    const match = slot.slotId.match(LIFTED_SLOT_PATTERN);
    const paint = match ? getStockTextPaint(slot) : undefined;
    if (match && paint) {
      liftedPaints.set(Number(match[1]), paint);
    }
  });
  const visiblePoses = options.timeline.filter((pose) => {
    return pose.visibility > 0;
  });
  return {
    staticObstacles: options.staticObstacles,
    guideObstacles:
      visiblePoses.length > 0
        ? getClusterGuideObstacles({
            input: options.input,
            positions: options.positions,
          })
        : [],
    poseLiftedObstacles: visiblePoses.map((pose) => {
      return getClusterLiftedPoseObstacles({ pose, liftedPaints });
    }),
  };
}

function _getClusterDifferentialDiagnostic({
  theme,
  bands,
  baseRect,
  prepared,
  guideTightens,
  liftedTightens,
}: DiagnosticQuery): ReturnType<typeof getClusterSlotDiagnostic> {
  const boxTightens = _doesStaticKindTighten(
    bands,
    baseRect,
    prepared.staticObstacles,
    "box",
  );
  const shapeTightens =
    guideTightens ||
    liftedTightens ||
    _doesStaticKindTighten(bands, baseRect, prepared.staticObstacles, "shape");
  const motionKinds = liftedTightens
    ? (["travel", "reveal"] as const)
    : guideTightens
      ? (["reveal"] as const)
      : undefined;
  return getClusterSlotDiagnostic({
    theme,
    boxNeighbor: boxTightens
      ? createClusterNeighbor("cases.keyBox", "sketch.box")
      : undefined,
    shapeNeighbor: shapeTightens
      ? createClusterNeighbor("cluster.shape", "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor: motionKinds
      ? createClusterNeighbor(
          "cluster.liftedArc",
          liftedTightens ? "motion.travel.easing" : "motion.reveal.easing",
        )
      : undefined,
  });
}

function _clearOnePostTextSlot(
  slot: TextSlot,
  theme: ResolvedVideoTheme,
  prepared: PreparedClusterObstacles,
): TextSlot {
  if (
    CONTAINED_SLOT_PATTERN.test(slot.slotId) ||
    slot.text.trim().length === 0
  ) {
    return slot;
  }
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const bands = _getSlotBands(slot);
  const clearedStatic = getBoundsClearedOfObstacles({
    bands,
    initial: _createEdgesFromRect(baseRect),
    obstacles: prepared.staticObstacles,
  });
  const clearedGuides = getBoundsClearedOfObstacles({
    bands,
    initial: _createEdgesFromRect(clearedStatic),
    obstacles: prepared.guideObstacles,
  });
  const clearedLifted = _clearAcrossLiftedPoses(
    bands,
    clearedStatic,
    prepared.poseLiftedObstacles,
  );
  return {
    ...slot,
    availableBounds: _clearAcrossLiftedPoses(
      bands,
      clearedGuides,
      prepared.poseLiftedObstacles,
    ),
    ..._getClusterDifferentialDiagnostic({
      theme,
      bands,
      baseRect,
      prepared,
      guideTightens: !_boundsMatch(clearedStatic, clearedGuides),
      liftedTightens: !_boundsMatch(clearedStatic, clearedLifted),
    }),
  };
}

/**
 * Clears post-text-clearance `cluster-epicurve-link` slots against static,
 * identity-guide, and animated lifted-case obstacles with differential
 * attribution.
 */
export function clearClusterTextSlots(
  options: ClearClusterOptions,
): TextSlot[] {
  const prepared = _prepareClusterObstacles(options);
  return options.slots
    .map((slot) => {
      return _clearOnePostTextSlot(slot, options.theme, prepared);
    })
    .map(_clampClearedSlot);
}
