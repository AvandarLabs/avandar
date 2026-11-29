import { prop } from "@avandar/utils";
import { createPublicWorksSegmentQuad } from "./clearPublicWorksObstacleBands";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PublicWorksMeasurementCheck.schema";
import type {
  PublicWorksFramePose,
  PublicWorksMotionKind,
  PublicWorksObstacle,
  PublicWorksObstacleKind,
  PublicWorksThemeMetrics,
} from "../PublicWorksMeasurementCheckTextGeometry";

type PublicWorksObstacleOptions = {
  input: Readonly<Input>;
  timeline: readonly PublicWorksFramePose[];
  metrics: Readonly<PublicWorksThemeMetrics>;
  onlyDifferenceVisible: boolean;
};

type ObserverGeometryOptions = Readonly<{
  handX: number;
  personX: number;
  labelX: number;
  metrics: Readonly<PublicWorksThemeMetrics>;
  motions: readonly PublicWorksMotionKind[];
}>;

const STATIC_MOTIONS: readonly PublicWorksMotionKind[] = [];
const TRAVEL_MOTIONS: readonly PublicWorksMotionKind[] = ["travel"];

function _createBox(
  box: StockObstacleBox,
  kind: PublicWorksObstacleKind,
  motions: readonly PublicWorksMotionKind[],
): PublicWorksObstacle {
  return { shape: "box", box, kind, motions };
}

function _getStructureDetailObstacles(
  isLowWall: boolean,
  observedWidth: number,
  metrics: Readonly<PublicWorksThemeMetrics>,
): PublicWorksObstacle[] {
  const { unitHalf, postHalf } = metrics;
  const boxes: readonly StockObstacleBox[] = isLowWall
    ? [
        {
          xMin: 200,
          xMax: 200 + observedWidth,
          yMin: 305 - unitHalf,
          yMax: 305 + unitHalf,
        },
        {
          xMin: 200,
          xMax: 200 + observedWidth,
          yMin: 335 - unitHalf,
          yMax: 335 + unitHalf,
        },
      ]
    : [
        { xMin: 200 - postHalf, xMax: 200 + postHalf, yMin: 285, yMax: 360 },
        {
          xMin: 200 + observedWidth - postHalf,
          xMax: 200 + observedWidth + postHalf,
          yMin: 285,
          yMax: 360,
        },
      ];
  return boxes.map((box) => {
    return _createBox(box, "shape", STATIC_MOTIONS);
  });
}

function _getStructureObstacles(
  input: Readonly<Input>,
  metrics: Readonly<PublicWorksThemeMetrics>,
): PublicWorksObstacle[] {
  const { unitHalf } = metrics;
  const promisedWidth = input.specification.length * 65;
  const observedWidth = input.observation.length * 65;
  const isLowWall = input.structure === "low-wall";
  return [
    _createBox(
      {
        xMin: 200 - unitHalf,
        xMax: 200 + promisedWidth + unitHalf,
        yMin: 266 - unitHalf,
        yMax: 360 + unitHalf,
      },
      "box",
      STATIC_MOTIONS,
    ),
    _createBox(
      {
        xMin: 200 - unitHalf,
        xMax: 200 + observedWidth + unitHalf,
        yMin: 275 - unitHalf,
        yMax: 275 + (isLowWall ? 85 : 10) + unitHalf,
      },
      "box",
      STATIC_MOTIONS,
    ),
    ..._getStructureDetailObstacles(isLowWall, observedWidth, metrics),
    _createBox(
      { xMin: 200 - unitHalf, xMax: 720 + unitHalf, yMin: 365, yMax: 375 },
      "shape",
      STATIC_MOTIONS,
    ),
  ];
}

function _getObserverLeaderObstacles(
  personX: number,
  labelX: number,
  unitHalf: number,
  motions: readonly PublicWorksMotionKind[],
): PublicWorksObstacle[] {
  const boxes: readonly StockObstacleBox[] = [
    {
      xMin: personX - unitHalf,
      xMax: personX + unitHalf,
      yMin: 452,
      yMax: 468 + unitHalf,
    },
    {
      xMin: Math.min(personX, labelX) - unitHalf,
      xMax: Math.max(personX, labelX) + unitHalf,
      yMin: 468 - unitHalf,
      yMax: 468 + unitHalf,
    },
    {
      xMin: labelX - unitHalf,
      xMax: labelX + unitHalf,
      yMin: 468 - unitHalf,
      yMax: 480,
    },
  ];
  return boxes.map((box) => {
    return _createBox(box, "shape", motions);
  });
}

function _getObserverObstacles({
  handX,
  personX,
  labelX,
  metrics,
  motions,
}: ObserverGeometryOptions): PublicWorksObstacle[] {
  const { unitHalf, emphasisHalf, personHalf } = metrics;
  const armQuad = createPublicWorksSegmentQuad(
    { x: personX, y: 421 },
    { x: handX, y: 386 },
    emphasisHalf,
  );
  const armObstacle: PublicWorksObstacle[] =
    armQuad.length > 0
      ? [{ shape: "polygon", kind: "shape", motions, points: armQuad }]
      : [];
  return [
    _createBox(
      {
        xMin: personX - 10 - personHalf,
        xMax: personX + 10 + personHalf,
        yMin: 421 - 21 - personHalf,
        yMax: 421 + 25 + personHalf,
      },
      "plain",
      motions,
    ),
    ...armObstacle,
    _createBox(
      { xMin: handX - 4, xMax: handX + 4, yMin: 382, yMax: 390 },
      "plain",
      motions,
    ),
    ..._getObserverLeaderObstacles(personX, labelX, unitHalf, motions),
  ];
}

function _getTapeAndObserverObstacles(
  poses: readonly PublicWorksFramePose[],
  metrics: Readonly<PublicWorksThemeMetrics>,
): PublicWorksObstacle[] {
  const endXs = poses.map(prop("endX"));
  const minEndX = Math.min(...endXs);
  const maxEndX = Math.max(...endXs);
  const sampleEndXs = minEndX === maxEndX ? [maxEndX] : [minEndX, maxEndX];
  return [
    _createBox(
      {
        xMin: Math.min(200, minEndX),
        xMax: Math.max(200, maxEndX),
        yMin: 386 - metrics.heavyHalf,
        yMax: 386 + metrics.heavyHalf,
      },
      "shape",
      TRAVEL_MOTIONS,
    ),
    ..._getObserverObstacles({
      handX: 200,
      personX: 170,
      labelX: 100,
      metrics,
      motions: STATIC_MOTIONS,
    }),
    ...sampleEndXs.flatMap((endX) => {
      return _getObserverObstacles({
        handX: endX,
        personX: endX + 30,
        labelX: 550,
        metrics,
        motions: TRAVEL_MOTIONS,
      });
    }),
  ];
}

/**
 * Returns every static and animated obstacle for
 * `public-works-measurement-check`, tagged by sketch and motion source.
 */
export function getPublicWorksObstacleBoxes({
  input,
  timeline,
  metrics,
  onlyDifferenceVisible,
}: Readonly<PublicWorksObstacleOptions>): PublicWorksObstacle[] {
  const poses = onlyDifferenceVisible
    ? timeline.filter((pose) => {
        return pose.differenceOpacity > 0;
      })
    : timeline;
  if (poses.length === 0) {
    return [];
  }
  return [
    ..._getStructureObstacles(input, metrics),
    ..._getTapeAndObserverObstacles(poses, metrics),
  ];
}
