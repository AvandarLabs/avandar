import { getCarbonPolylineObstacleBoxes } from "./getCarbonPolylineObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CarbonStorageAccounting.schema";
import type {
  CarbonFramePose,
  CarbonThemeMetrics,
} from "../CarbonStorageAccountingTextGeometry";

const STROKE_HALF = 0.5;
const PERSON_SCALE = 42 / 48;

const EQUIPMENT_BOX: StockObstacleBox = {
  xMin: 204.5,
  xMax: 297.5,
  yMin: 283.5,
  yMax: 370.5,
};

const STATIC_SHAPE_BOXES: readonly StockObstacleBox[] = [
  { xMin: 50 - STROKE_HALF, xMax: 50 + STROKE_HALF, yMin: 290, yMax: 412.5 },
  {
    xMin: 50 - STROKE_HALF,
    xMax: 475,
    yMin: 412 - STROKE_HALF,
    yMax: 412 + STROKE_HALF,
  },
  { xMin: 272.5, xMax: 287.5, yMin: 346.5, yMax: 361.5 },
];

/** Returns `StockRect` obstacles in the physical capture and storage column. */
export function getCarbonPhysicalBoxObstacles(
  metrics: Readonly<CarbonThemeMetrics>,
): StockObstacleBox[] {
  const { defaultHalf } = metrics;
  return [
    EQUIPMENT_BOX,
    {
      xMin: 275 - defaultHalf,
      xMax: 445 + defaultHalf,
      yMin: 438 - defaultHalf,
      yMax: 520 + defaultHalf,
    },
  ];
}

function _getStaticShapeObstacles(
  input: Readonly<Input>,
  metrics: Readonly<CarbonThemeMetrics>,
): StockObstacleBox[] {
  const { heavyHalf, intakeHalf, personStrokeHalf } = metrics;
  const viewBoxes: StockObstacleBox[] =
    input.view === "cutaway"
      ? [
          { xMin: 245, xMax: 474, yMin: 434.5, yMax: 435.5 },
          { xMin: 245, xMax: 474, yMin: 534.5, yMax: 535.5 },
        ]
      : [
          {
            xMin: 275 - heavyHalf,
            xMax: 275 + heavyHalf,
            yMin: 520,
            yMax: 535,
          },
          {
            xMin: 445 - heavyHalf,
            xMax: 445 + heavyHalf,
            yMin: 520,
            yMax: 535,
          },
        ];
  const personBox: StockObstacleBox = {
    xMin: 150 - 10 * PERSON_SCALE - personStrokeHalf,
    xMax: 150 + 19 * PERSON_SCALE + personStrokeHalf,
    yMin: 325 - 21 * PERSON_SCALE - personStrokeHalf,
    yMax: 325 + 25 * PERSON_SCALE + personStrokeHalf,
  };
  return [
    ...STATIC_SHAPE_BOXES,
    { xMin: 70, xMax: 245, yMin: 360 - intakeHalf, yMax: 360 + intakeHalf },
    ...viewBoxes,
    personBox,
  ];
}

function _getOperatorArmObstacles(
  pose: Readonly<CarbonFramePose>,
  emphasisHalf: number,
): StockObstacleBox[] {
  const { cueProgress } = pose;
  const handX = 174 + (280 - 174) * cueProgress;
  const handY = 337 + (354 - 337) * cueProgress;
  const elbowY = 330 + (339 - 330) * cueProgress;
  const armBoxes = getCarbonPolylineObstacleBoxes(
    [
      { x: 150, y: 325 },
      { x: 210, y: elbowY },
      { x: handX, y: handY },
    ],
    emphasisHalf,
  );
  return [
    ...armBoxes,
    { xMin: handX - 3, xMax: handX + 3, yMin: handY - 3, yMax: handY + 3 },
  ];
}

function _getRetainedRibbonObstacles(
  transferProgress: number,
  retainedHalf: number,
): StockObstacleBox[] {
  if (retainedHalf <= 0) {
    return [];
  }
  const bottomY = 360 + 105 * transferProgress;
  return [
    {
      xMin: 260 - retainedHalf,
      xMax: 260 + retainedHalf,
      yMin: 360,
      yMax: bottomY + retainedHalf,
    },
    {
      xMin: 260 - retainedHalf,
      xMax: 260 + 85 * transferProgress,
      yMin: bottomY - retainedHalf,
      yMax: bottomY + retainedHalf,
    },
  ];
}

function _getReleasedRibbonObstaclesForPose(
  transferProgress: number,
  releasedHalf: number,
): StockObstacleBox[] {
  if (releasedHalf <= 0) {
    return [];
  }
  const endX = 260 + 260 * transferProgress;
  const topY = 360 - 90 * transferProgress;
  return [
    {
      xMin: 260,
      xMax: endX + releasedHalf,
      yMin: 360 - releasedHalf,
      yMax: 360 + releasedHalf,
    },
    {
      xMin: endX - releasedHalf,
      xMax: endX + releasedHalf,
      yMin: topY,
      yMax: 360 + releasedHalf,
    },
  ];
}

/** Returns animated released-ribbon boxes across all timeline poses. */
export function getCarbonReleasedRibbonObstacles(
  timeline: readonly CarbonFramePose[],
  metrics: Readonly<CarbonThemeMetrics>,
): StockObstacleBox[] {
  if (metrics.releasedHalf <= 0) {
    return [];
  }
  return timeline.flatMap((pose) => {
    return _getReleasedRibbonObstaclesForPose(
      pose.transferProgress,
      metrics.releasedHalf,
    );
  });
}

/** Collects animated operator arm and physical flow ribbon obstacles. */
export function getCarbonPhysicalMotionObstacles(
  timeline: readonly CarbonFramePose[],
  metrics: Readonly<CarbonThemeMetrics>,
): StockObstacleBox[] {
  return timeline.flatMap((pose) => {
    return [
      ..._getOperatorArmObstacles(pose, metrics.emphasisHalf),
      ..._getRetainedRibbonObstacles(
        pose.transferProgress,
        metrics.retainedHalf,
      ),
      ..._getReleasedRibbonObstaclesForPose(
        pose.transferProgress,
        metrics.releasedHalf,
      ),
    ];
  });
}

/** Collects static and animated sketched-shape obstacles in physical column. */
export function getCarbonPhysicalShapeObstacles(
  input: Readonly<Input>,
  timeline: readonly CarbonFramePose[],
  metrics: Readonly<CarbonThemeMetrics>,
): StockObstacleBox[] {
  return [
    ..._getStaticShapeObstacles(input, metrics),
    ...getCarbonPhysicalMotionObstacles(timeline, metrics),
  ];
}

/** Collects static equipment and animated physical flow obstacles for poses. */
export function getCarbonPhysicalObstacles(
  input: Readonly<Input>,
  timeline: readonly CarbonFramePose[],
  metrics: Readonly<CarbonThemeMetrics>,
): StockObstacleBox[] {
  return [
    ...getCarbonPhysicalBoxObstacles(metrics),
    ...getCarbonPhysicalShapeObstacles(input, timeline, metrics),
  ];
}

function _getNetBracketObstacles(
  showNetAccounting: boolean,
  defaultHalf: number,
): StockObstacleBox[] {
  if (!showNetAccounting) {
    return [];
  }
  return [
    {
      xMin: 535 - defaultHalf,
      xMax: 535 + defaultHalf,
      yMin: 490,
      yMax: 550 + defaultHalf,
    },
    {
      xMin: 535 - defaultHalf,
      xMax: 925 + defaultHalf,
      yMin: 550 - defaultHalf,
      yMax: 550 + defaultHalf,
    },
    {
      xMin: 925 - defaultHalf,
      xMax: 925 + defaultHalf,
      yMin: 490,
      yMax: 550 + defaultHalf,
    },
  ];
}

/** Collects bracket and emission-ribbon obstacles in the accounting column. */
export function getCarbonAccountingObstacles(
  input: Readonly<Input>,
  metrics: Readonly<CarbonThemeMetrics>,
): StockObstacleBox[] {
  const { defaultHalf, emissionHalves } = metrics;
  const rightBracket: StockObstacleBox[] = [
    {
      xMin: 918 - defaultHalf,
      xMax: 918 + defaultHalf,
      yMin: 183,
      yMax: 442 + defaultHalf,
    },
    {
      xMin: 900,
      xMax: 918 + defaultHalf,
      yMin: 442 - defaultHalf,
      yMax: 442 + defaultHalf,
    },
  ];
  const emissionRibbons = emissionHalves.flatMap((half, index) => {
    if (half <= 0) {
      return [];
    }
    const y = 264 + index * 80;
    return [{ xMin: 540, xMax: 918, yMin: y - half, yMax: y + half }];
  });
  return [
    ...rightBracket,
    ...emissionRibbons,
    ..._getNetBracketObstacles(input.showNetAccounting, defaultHalf),
  ];
}
