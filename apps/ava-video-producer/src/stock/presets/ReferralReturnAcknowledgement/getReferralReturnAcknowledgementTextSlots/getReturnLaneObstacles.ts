import {
  getReturnDividerObstacle,
  getReturnPersonObstacle,
  getReturnSlipObstacle,
  RETURN_BRACKET_OBSTACLES,
  shiftReturnObstacleX,
} from "./getReturnSlotHelpers";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type {
  ReturnFramePose,
  ReturnLanePose,
  ReturnMotionKind,
  ReturnObstacle,
} from "../ReferralReturnAcknowledgementTextGeometry";

function _getStaticLaneObstacles(
  index: number,
  laneY: number,
  showLedger: boolean,
): ReturnObstacle[] {
  const topObstacles =
    index === 0
      ? [...RETURN_BRACKET_OBSTACLES]
      : [getReturnDividerObstacle(laneY - (showLedger ? 58 : 72), showLedger)];
  const marker: ReturnObstacle[] = showLedger
    ? [
        {
          shape: "circle",
          cx: 355,
          cy: laneY,
          radius: 5,
          kind: "static",
          motions: [],
        },
      ]
    : [];
  return [
    ...topObstacles,
    getReturnDividerObstacle(laneY, showLedger),
    ...marker,
  ];
}

/** Returns moving lane geometry obstacles (person, slip, receipt) for pose. */
export function getReturnLaneDynamicObstacles(
  lanePose: Readonly<ReturnLanePose>,
  personHalf: number,
): ReturnObstacle[] {
  const isWalking = lanePose.travel > 0 && lanePose.travel < 1;
  const personMotions: readonly ReturnMotionKind[] =
    lanePose.travel !== 0 ? ["travel"] : [];
  const receiptMotions: readonly ReturnMotionKind[] =
    lanePose.receiptProgress !== 0 ? ["travel"] : [];
  const base: ReturnObstacle[] = [
    getReturnPersonObstacle(
      lanePose.x,
      lanePose.y,
      isWalking,
      personHalf,
      personMotions,
    ),
    getReturnSlipObstacle(lanePose.x, lanePose.y, personMotions),
  ];
  return lanePose.returned
    ? [
        ...base,
        {
          shape: "box",
          box: {
            xMin: lanePose.receiptX,
            xMax: lanePose.receiptX + 25,
            yMin: lanePose.y + 4,
            yMax: lanePose.y + 20,
          },
          kind: "static",
          motions: receiptMotions,
        },
      ]
    : base;
}

function _createBandObstacles(
  bands: readonly StockSlotLineBox[],
  shiftX: number,
  motions: readonly ReturnMotionKind[],
): ReturnObstacle[] {
  return bands.map((band) => {
    return {
      shape: "box",
      box: {
        xMin: band.xMin + shiftX,
        xMax: band.xMax + shiftX,
        yMin: band.yMin,
        yMax: band.yMax,
      },
      kind: "static",
      motions,
    };
  });
}

/** Returns shifted static and dynamic lane obstacles across all poses. */
export function getReturnPersonObstaclesAcrossPoses(
  index: number,
  showLedger: boolean,
  personHalf: number,
  staticPeerBands: readonly StockSlotLineBox[],
  timeline: readonly ReturnFramePose[],
): ReturnObstacle[] {
  const laneY = 162 + index * (showLedger ? 58 : 72);
  const staticObstacles = [
    ..._getStaticLaneObstacles(index, laneY, showLedger),
    ..._createBandObstacles(staticPeerBands, 0, []),
  ];
  return timeline.flatMap((pose) => {
    const lanePose = pose.lanes[index];
    const deltaX = lanePose.x - 180;
    return [
      ...staticObstacles,
      ...getReturnLaneDynamicObstacles(lanePose, personHalf),
    ].map((item) => {
      return shiftReturnObstacleX(item, deltaX);
    });
  });
}

/** Returns static and moving lane obstacles for one state-caption slot. */
export function getReturnCaptionObstaclesAcrossPoses(
  index: number,
  laneY: number,
  personHalf: number,
  personLabelBands: readonly StockSlotLineBox[],
  timeline: readonly ReturnFramePose[],
): ReturnObstacle[] {
  return [
    ..._getStaticLaneObstacles(index, laneY, false),
    ...timeline.flatMap((pose) => {
      const lanePose = pose.lanes[index];
      const deltaX = lanePose.x - 180;
      const personMotions: readonly ReturnMotionKind[] =
        lanePose.travel !== 0 ? ["travel"] : [];
      return [
        ...getReturnLaneDynamicObstacles(lanePose, personHalf),
        ..._createBandObstacles(personLabelBands, deltaX, personMotions),
      ];
    }),
  ];
}
