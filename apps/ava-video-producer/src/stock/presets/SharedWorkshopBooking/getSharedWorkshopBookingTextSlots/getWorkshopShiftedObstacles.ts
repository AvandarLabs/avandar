import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  getWorkshopThemeMetrics,
  type WorkshopFramePose,
  type WorkshopMotionKind,
  type WorkshopThemeMetrics,
} from "../SharedWorkshopBookingTextGeometry";
import {
  shiftWorkshopObstacles,
  type WorkshopObstacle,
} from "./clearWorkshopObstacleBands";
import {
  getWorkshopRectBorderObstacles,
  getWorkshopRequestPoseObstacles,
} from "./getWorkshopObstacleHelpers";
import { getWorkshopStaticObstacles } from "./getWorkshopStaticObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SharedWorkshopBooking.schema";

/** Context shared when clearing moving workshop request badge slots. */
export type WorkshopRequestClearContext = {
  theme: ResolvedVideoTheme;
  timeline: readonly WorkshopFramePose[];
  metrics: Readonly<WorkshopThemeMetrics>;
  staticObstacles: readonly WorkshopObstacle[];
  staticTextObstacles: readonly WorkshopObstacle[];
  stripBandsByIndex: ReadonlyArray<readonly StockSlotLineBox[]>;
  personBandsByIndex: ReadonlyArray<readonly StockSlotLineBox[]>;
};

/** Precomputed static, dynamic, and moving-badge obstacle environment. */
export type WorkshopClearEnvironment = Readonly<{
  sceneObstacles: readonly WorkshopObstacle[];
  requestContext: WorkshopRequestClearContext;
}>;

function _createShiftedBandObstacles(
  bands: readonly StockSlotLineBox[],
  shiftX: number,
  shiftY: number,
  motions: readonly WorkshopMotionKind[],
): WorkshopObstacle[] {
  return bands.map((band): WorkshopObstacle => {
    return {
      shape: "box",
      box: {
        xMin: band.xMin + shiftX,
        xMax: band.xMax + shiftX,
        yMin: band.yMin + shiftY,
        yMax: band.yMax + shiftY,
      },
      kind: "static",
      motions,
    };
  });
}

function _createTextObstaclesForRequest(
  requestPose: Readonly<WorkshopFramePose["requests"][number]>,
  requestIndex: number,
  stripBandsByIndex: ReadonlyArray<readonly StockSlotLineBox[]>,
  personBandsByIndex: ReadonlyArray<readonly StockSlotLineBox[]>,
  excludeKey?: string,
): WorkshopObstacle[] {
  const isStripMoving =
    requestPose.horizontal !== 0 || requestPose.vertical !== 0;
  const isPersonMoving = isStripMoving || requestPose.use !== 0;
  const refPersonX = requestPose.requestedX + requestPose.width / 2;
  const refPersonY = requestPose.requestedY - 28;
  const stripObstacles =
    excludeKey === `strip:${requestIndex}`
      ? []
      : _createShiftedBandObstacles(
          stripBandsByIndex[requestIndex] ?? [],
          requestPose.x - requestPose.requestedX,
          requestPose.y - requestPose.requestedY,
          isStripMoving ? ["travel"] : [],
        );
  const personObstacles =
    excludeKey === `person:${requestIndex}`
      ? []
      : _createShiftedBandObstacles(
          personBandsByIndex[requestIndex] ?? [],
          requestPose.personX - refPersonX,
          requestPose.personY - refPersonY,
          isPersonMoving ? ["travel"] : [],
        );
  return [...stripObstacles, ...personObstacles];
}

function _getTextObstaclesAtPose(
  pose: Readonly<WorkshopFramePose>,
  stripBandsByIndex: ReadonlyArray<readonly StockSlotLineBox[]>,
  personBandsByIndex: ReadonlyArray<readonly StockSlotLineBox[]>,
  excludeKey?: string,
): WorkshopObstacle[] {
  return pose.requests.flatMap((requestPose, requestIndex) => {
    return _createTextObstaclesForRequest(
      requestPose,
      requestIndex,
      stripBandsByIndex,
      personBandsByIndex,
      excludeKey,
    );
  });
}

function _getStaticTextObstacles(
  baseSlots: readonly WrappedTextSlot[],
): WorkshopObstacle[] {
  return baseSlots
    .filter((slot) => {
      const field = slot.fieldPath[2];
      return field !== "stripNumber" && field !== "personNumber";
    })
    .flatMap((slot) => {
      return getStockSlotLineBounds(slot).map((band): WorkshopObstacle => {
        return { shape: "box", box: band, kind: "static", motions: [] };
      });
    });
}

/** Builds static, dynamic, and moving-badge obstacle sets for one scene. */
export function createWorkshopClearEnvironment(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  baseSlots: readonly WrappedTextSlot[],
  requestBaseSlots: readonly WrappedTextSlot[],
  timeline: readonly WorkshopFramePose[],
): WorkshopClearEnvironment {
  const metrics = getWorkshopThemeMetrics(theme);
  const staticObstacles = getWorkshopStaticObstacles(input, metrics);
  const allDynamicObstacles = timeline.flatMap((pose) => {
    return pose.requests.flatMap((requestPose) => {
      return getWorkshopRequestPoseObstacles(requestPose, metrics, true);
    });
  });
  const stripBandsByIndex = input.requests.map((_request, index) => {
    return getStockSlotLineBounds(requestBaseSlots[index * 4]);
  });
  const personBandsByIndex = input.requests.map((_request, index) => {
    return getStockSlotLineBounds(requestBaseSlots[index * 4 + 3]);
  });
  const movingTextObstacles = timeline.flatMap((pose) => {
    return _getTextObstaclesAtPose(pose, stripBandsByIndex, personBandsByIndex);
  });
  return {
    sceneObstacles: [
      ...staticObstacles,
      ...allDynamicObstacles,
      ...movingTextObstacles,
    ],
    requestContext: {
      theme,
      timeline,
      metrics,
      staticObstacles,
      staticTextObstacles: _getStaticTextObstacles(baseSlots),
      stripBandsByIndex,
      personBandsByIndex,
    },
  };
}

function _getOtherRequestObstacles(
  context: Readonly<WorkshopRequestClearContext>,
  pose: Readonly<WorkshopFramePose>,
  excludeIndex: number,
): WorkshopObstacle[] {
  return pose.requests.flatMap((requestPose, requestIndex) => {
    return requestIndex === excludeIndex
      ? []
      : [
          ...getWorkshopRequestPoseObstacles(
            requestPose,
            context.metrics,
            true,
          ),
          ..._createTextObstaclesForRequest(
            requestPose,
            requestIndex,
            context.stripBandsByIndex,
            context.personBandsByIndex,
          ),
        ];
  });
}

function _collectShiftedBadgePoseObstacles(
  context: Readonly<WorkshopRequestClearContext>,
  pose: Readonly<WorkshopFramePose>,
  index: number,
  badgeKind: "strip" | "person",
  deltaX: number,
  deltaY: number,
): WorkshopObstacle[] {
  const current = pose.requests[index];
  const isSameCoMoving = current.use === 0;
  const sameObstacles = [
    ...getWorkshopRequestPoseObstacles(
      current,
      context.metrics,
      badgeKind === "person",
    ),
    ..._createTextObstaclesForRequest(
      current,
      index,
      context.stripBandsByIndex,
      context.personBandsByIndex,
      `${badgeKind}:${index}`,
    ),
  ];
  const relativeObstacles = [
    ...context.staticObstacles,
    ...context.staticTextObstacles,
    ..._getOtherRequestObstacles(context, pose, index),
    ...(isSameCoMoving ? [] : sameObstacles),
  ];
  const coMovingObstacles = isSameCoMoving
    ? sameObstacles.map((obstacle) => {
        return { ...obstacle, motions: [] };
      })
    : [];
  return [
    ...shiftWorkshopObstacles(relativeObstacles, deltaX, deltaY, "travel"),
    ...shiftWorkshopObstacles(coMovingObstacles, deltaX, deltaY),
  ];
}

/** Returns obstacles shifted into one moving strip-number slot's frame. */
export function getWorkshopShiftedStripObstacles(
  context: Readonly<WorkshopRequestClearContext>,
  index: number,
): WorkshopObstacle[] {
  const { timeline, metrics } = context;
  const referencePose = timeline[0].requests[index];
  const ownBorders = getWorkshopRectBorderObstacles(
    referencePose.requestedX,
    referencePose.requestedY,
    referencePose.width,
    40,
    metrics.defaultHalf,
    "box",
    [],
  );
  const shiftedPerFrame = timeline.flatMap((pose) => {
    const current = pose.requests[index];
    return _collectShiftedBadgePoseObstacles(
      context,
      pose,
      index,
      "strip",
      current.x - referencePose.requestedX,
      current.y - referencePose.requestedY,
    );
  });
  return [...ownBorders, ...shiftedPerFrame];
}

/** Returns obstacles shifted into one moving person-number slot's frame. */
export function getWorkshopShiftedPersonObstacles(
  context: Readonly<WorkshopRequestClearContext>,
  index: number,
  referencePersonX: number,
  referencePersonY: number,
): WorkshopObstacle[] {
  return context.timeline.flatMap((pose) => {
    const current = pose.requests[index];
    return _collectShiftedBadgePoseObstacles(
      context,
      pose,
      index,
      "person",
      current.personX - referencePersonX,
      current.personY - referencePersonY,
    );
  });
}
