import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PublicWorksMeasurementCheck.schema";
import type {
  PublicWorksFramePose,
  PublicWorksThemeMetrics,
} from "../PublicWorksMeasurementCheckTextGeometry";

type PublicWorksObstacleOptions = {
  input: Readonly<Input>;
  timeline: readonly PublicWorksFramePose[];
  metrics: Readonly<PublicWorksThemeMetrics>;
  onlyDifferenceVisible: boolean;
};

function _getStructureObstacles(
  input: Readonly<Input>,
  metrics: Readonly<PublicWorksThemeMetrics>,
): StockObstacleBox[] {
  const { unitHalf, postHalf } = metrics;
  const promisedWidth = input.specification.length * 65;
  const observedWidth = input.observation.length * 65;
  const structureHeight = input.structure === "low-wall" ? 85 : 10;
  const handrailPosts: StockObstacleBox[] =
    input.structure === "handrail"
      ? [
          { xMin: 200 - postHalf, xMax: 200 + postHalf, yMin: 285, yMax: 360 },
          {
            xMin: 200 + observedWidth - postHalf,
            xMax: 200 + observedWidth + postHalf,
            yMin: 285,
            yMax: 360,
          },
        ]
      : [];
  return [
    {
      xMin: 200 - unitHalf,
      xMax: 200 + promisedWidth + unitHalf,
      yMin: 266 - unitHalf,
      yMax: 360 + unitHalf,
    },
    {
      xMin: 200 - unitHalf,
      xMax: 200 + observedWidth + unitHalf,
      yMin: 275 - unitHalf,
      yMax: 275 + structureHeight + unitHalf,
    },
    ...handrailPosts,
    { xMin: 200 - unitHalf, xMax: 720 + unitHalf, yMin: 365, yMax: 375 },
  ];
}

function _getObserverObstacles(
  handX: number,
  personX: number,
  labelX: number,
  metrics: Readonly<PublicWorksThemeMetrics>,
): StockObstacleBox[] {
  const { unitHalf, emphasisHalf, personHalf } = metrics;
  return [
    {
      xMin: personX - 10 - personHalf,
      xMax: personX + 10 + personHalf,
      yMin: 421 - 21 - personHalf,
      yMax: 421 + 25 + personHalf,
    },
    {
      xMin: Math.min(personX, handX) - emphasisHalf,
      xMax: Math.max(personX, handX) + emphasisHalf,
      yMin: 386 - emphasisHalf,
      yMax: 421 + emphasisHalf,
    },
    { xMin: handX - 4, xMax: handX + 4, yMin: 382, yMax: 390 },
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
}

/**
 * Returns every static and animated obstacle box for
 * `public-works-measurement-check`, including the promised outline, built
 * structure, ruler, tape, observer glyphs, and observer leaders.
 */
export function getPublicWorksObstacleBoxes({
  input,
  timeline,
  metrics,
  onlyDifferenceVisible,
}: Readonly<PublicWorksObstacleOptions>): StockObstacleBox[] {
  const poses = onlyDifferenceVisible
    ? timeline.filter((pose) => {
        return pose.differenceOpacity > 0;
      })
    : timeline;
  if (poses.length === 0) {
    return [];
  }
  const endXs = poses.map((pose) => {
    return pose.endX;
  });
  const minEndX = Math.min(...endXs);
  const maxEndX = Math.max(...endXs);
  const sampleEndXs = minEndX === maxEndX ? [maxEndX] : [minEndX, maxEndX];
  return [
    ..._getStructureObstacles(input, metrics),
    {
      xMin: 200,
      xMax: maxEndX,
      yMin: 386 - metrics.heavyHalf,
      yMax: 386 + metrics.heavyHalf,
    },
    ..._getObserverObstacles(200, 170, 100, metrics),
    ...sampleEndXs.flatMap((endX) => {
      return _getObserverObstacles(endX, endX + 30, 550, metrics);
    }),
  ];
}
