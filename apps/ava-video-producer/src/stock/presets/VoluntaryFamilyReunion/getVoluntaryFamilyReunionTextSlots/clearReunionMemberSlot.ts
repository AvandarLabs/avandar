import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createReunionNeighbor,
  getReunionSlotDiagnostic,
  type ReunionFramePose,
  type ReunionMemberPose,
  type ReunionMotionKind,
  type ReunionSlotDiagnostic,
  type ReunionThemeMetrics,
} from "../VoluntaryFamilyReunionTextGeometry";
import {
  clearReunionObstacleBands,
  doesReunionCategoryContribute,
  doesReunionMotionStrictlyTighten,
  shiftReunionObstacleX,
  type ReunionObstacle,
} from "./clearReunionObstacleBands";
import { getReunionMemberBodyObstacles } from "./getReunionMemberBodyObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

const NO_MOTION: readonly ReunionMotionKind[] = [];
const TRAVEL_MOTION: readonly ReunionMotionKind[] = ["travel"];

/** Options for clearing one moving member slot against shifted obstacles. */
export type ReunionMemberClearOptions = {
  slot: Readonly<WrappedTextSlot>;
  theme: ResolvedVideoTheme;
  timeline: readonly ReunionFramePose[];
  staticOuterObstacles: readonly ReunionObstacle[];
  memberBandsByIndex: ReadonlyMap<number, readonly StockTextRectangle[]>;
  metrics: Readonly<ReunionThemeMetrics>;
  globalIndex: number;
};

function _getShiftedCanvasBounds(
  timeline: readonly ReunionFramePose[],
  globalIndex: number,
  initial: Readonly<StockTextRectangle>,
  includeMovingPoses: boolean,
): StockTextRectangle {
  return timeline.reduce<StockTextRectangle>((current, pose) => {
    const isMoving = Math.abs(pose.travel) > 1e-9;
    if (!includeMovingPoses && isMoving) {
      return current;
    }
    const deltaX =
      pose.members[globalIndex].x - pose.members[globalIndex].finalX;
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, initial);
}

function _getShiftedMemberPeerObstacles(
  pose: Readonly<ReunionFramePose>,
  self: Readonly<ReunionMemberPose>,
  deltaX: number,
  memberBandsByIndex: ReadonlyMap<number, readonly StockTextRectangle[]>,
): ReunionObstacle[] {
  const isMoving = Math.abs(pose.travel) > 1e-9;
  return pose.members.flatMap((other) => {
    if (other.globalIndex === self.globalIndex) {
      return [];
    }
    const bands = memberBandsByIndex.get(other.globalIndex) ?? [];
    const relativeShift = other.x - other.finalX - deltaX;
    const motions =
      Math.abs(relativeShift) > 1e-9 && isMoving ? TRAVEL_MOTION : NO_MOTION;
    return bands.map((band) => {
      return {
        shape: "box" as const,
        box: {
          xMin: band.x + relativeShift,
          xMax: band.x + band.width + relativeShift,
          yMin: band.y,
          yMax: band.y + band.height,
        },
        kind: "static" as const,
        motions,
      };
    });
  });
}

function _getMemberPoseKey(
  pose: Readonly<ReunionFramePose>,
  deltaX: number,
): string {
  const memberPart = pose.members
    .map((member) => {
      return `${member.x.toFixed(2)},${member.stride.toFixed(2)},${member.handX.toFixed(2)},${member.handY.toFixed(2)},${member.accepting ? 1 : 0}`;
    })
    .join(";");
  return `${Math.abs(pose.travel) > 1e-9 ? 1 : 0}:${Math.abs(pose.greeting) > 1e-9 ? 1 : 0}:${pose.frame < 60 ? 1 : 0}:${deltaX.toFixed(2)}|${memberPart}`;
}

function _getShiftedObstaclesForMember(
  options: Readonly<ReunionMemberClearOptions>,
): ReunionObstacle[] {
  const {
    timeline,
    staticOuterObstacles,
    memberBandsByIndex,
    metrics,
    globalIndex,
  } = options;
  const seenKeys = new Set<string>();
  return timeline.flatMap((pose) => {
    const self = pose.members[globalIndex];
    const deltaX = self.x - self.finalX;
    const key = _getMemberPoseKey(pose, deltaX);
    if (seenKeys.has(key)) {
      return [];
    }
    seenKeys.add(key);
    const relativeMotions =
      Math.abs(pose.travel) > 1e-9 ? TRAVEL_MOTION : NO_MOTION;
    const outer = staticOuterObstacles.map((obstacle) => {
      return shiftReunionObstacleX(obstacle, deltaX, relativeMotions);
    });
    const bodies = pose.members.flatMap((member) => {
      const coMoves =
        member.globalIndex === globalIndex ||
        member.groupIndex === self.groupIndex;
      return getReunionMemberBodyObstacles({
        pose,
        member,
        metrics,
        shiftX: deltaX,
        coMovesWithSlot: coMoves,
        extraMotions: coMoves ? NO_MOTION : relativeMotions,
      });
    });
    return [
      ...outer,
      ...bodies,
      ..._getShiftedMemberPeerObstacles(pose, self, deltaX, memberBandsByIndex),
    ];
  });
}

function _getCategoryRect(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ReunionObstacle[],
  kind: "box" | "shape",
): StockTextRectangle {
  return clearReunionObstacleBands(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.kind === kind;
    }),
  );
}

function _getMemberDiagnostic(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  staticCanvasBase: Readonly<StockTextRectangle>,
  poseCanvasBase: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly ReunionObstacle[],
): ReunionSlotDiagnostic | undefined {
  const boxRect = _getCategoryRect(bands, poseCanvasBase, obstacles, "box");
  const shapeRect = _getCategoryRect(bands, poseCanvasBase, obstacles, "shape");
  const withoutTravel = clearReunionObstacleBands(
    bands,
    staticCanvasBase,
    obstacles.filter((obstacle) => {
      return obstacle.motions.length === 0;
    }),
  );
  const motionKinds: ReunionMotionKind[] = doesReunionMotionStrictlyTighten(
    withoutTravel,
    allRect,
  )
    ? ["travel"]
    : [];
  return getReunionSlotDiagnostic({
    theme,
    boxNeighbor: doesReunionCategoryContribute(poseCanvasBase, allRect, boxRect)
      ? createReunionNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: doesReunionCategoryContribute(
      poseCanvasBase,
      allRect,
      shapeRect,
    )
      ? createReunionNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createReunionNeighbor(slot.slotId, "motion.travel.easing")
        : undefined,
  });
}

/** Clears one moving member slot against shifted obstacles and canvas. */
export function clearReunionMemberSlot(
  options: Readonly<ReunionMemberClearOptions>,
): WrappedTextSlot {
  const { slot, theme, timeline, globalIndex } = options;
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const staticBase = _getShiftedCanvasBounds(
    timeline,
    globalIndex,
    baseRect,
    false,
  );
  const poseBase = _getShiftedCanvasBounds(
    timeline,
    globalIndex,
    baseRect,
    true,
  );
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(poseBase, poseBase),
    };
  }
  const bands = getStockSlotLineBounds(slot);
  const obstacles = _getShiftedObstaclesForMember(options);
  const allRect = clearReunionObstacleBands(bands, poseBase, obstacles);
  const diagnostic = _getMemberDiagnostic(
    slot,
    theme,
    bands,
    staticBase,
    poseBase,
    allRect,
    obstacles,
  );
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}
