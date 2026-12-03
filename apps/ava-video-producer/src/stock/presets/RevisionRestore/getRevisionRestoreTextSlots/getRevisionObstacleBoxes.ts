import { REVISION_UNIT_HALF_STROKE } from "../RevisionRestoreTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../RevisionRestore.schema";
import type {
  RevisionFramePose,
  RevisionThemeMetrics,
} from "../RevisionRestoreTextGeometry";

function _getDrawerBoxes(
  hasDrawer: boolean,
  defaultHalf: number,
): StockObstacleBox[] {
  const strokeHalf = hasDrawer ? defaultHalf : REVISION_UNIT_HALF_STROKE;
  const leftTop = hasDrawer ? 385 : 382;
  const baseBoxes: StockObstacleBox[] = [
    {
      xMin: 30 - strokeHalf,
      xMax: 30 + strokeHalf,
      yMin: leftTop,
      yMax: 582 + strokeHalf,
    },
    {
      xMin: 30 - strokeHalf,
      xMax: hasDrawer ? 930 + strokeHalf : 930,
      yMin: 582 - strokeHalf,
      yMax: 582 + strokeHalf,
    },
  ];
  if (!hasDrawer) {
    return baseBoxes;
  }
  return [
    ...baseBoxes,
    {
      xMin: 930 - strokeHalf,
      xMax: 930 + strokeHalf,
      yMin: 385,
      yMax: 582 + strokeHalf,
    },
    {
      xMin: 30,
      xMax: 930,
      yMin: 390 - strokeHalf,
      yMax: 390 + strokeHalf,
    },
  ];
}

/** Collects document, drawer, and history card boxes for heading slots. */
export function getRevisionHeadingObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<RevisionFramePose>,
  metrics: Readonly<RevisionThemeMetrics>,
  selectedIndex: number,
): StockObstacleBox[] {
  if (!pose.rootVisible) {
    return [];
  }
  const { defaultHalf, hairlineHalf } = metrics;
  const documentBox: StockObstacleBox = {
    xMin: 270 - defaultHalf,
    xMax: 690 + defaultHalf,
    yMin: 140 - defaultHalf,
    yMax: 340 + defaultHalf,
  };
  const savedCardBoxes = input.revisions.flatMap((_revision, index) => {
    if (!pose.savedVisible[index]) {
      return [];
    }
    const cardX = 40 + index * 225;
    const cardHalf = index === selectedIndex ? defaultHalf : hairlineHalf;
    return [
      {
        xMin: cardX - cardHalf,
        xMax: cardX + 205 + cardHalf,
        yMin: 382 - cardHalf,
        yMax: 572 + cardHalf,
      },
    ];
  });
  return [
    documentBox,
    ..._getDrawerBoxes(input.showStorageDrawer, defaultHalf),
    ...savedCardBoxes,
  ];
}

/** Collects active change-notch boxes inside the working document at `pose`. */
export function getRevisionNotchBoxesForPose(
  previous: readonly string[],
  selected: readonly string[],
  pose: Readonly<RevisionFramePose>,
  heavyHalf: number,
): StockObstacleBox[] {
  if (!pose.notchesVisible) {
    return [];
  }
  const numLines = Math.max(previous.length, selected.length);
  return Array.from({ length: numLines }, (_unused, index) => {
    return index;
  }).flatMap((index) => {
    if (previous[index] === selected[index]) {
      return [];
    }
    const notchY = 168 + index * 53;
    return [
      {
        xMin: 278,
        xMax: 286,
        yMin: notchY - heavyHalf,
        yMax: notchY + heavyHalf,
      },
    ];
  });
}
