import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CarbonStorageAccounting.schema";
import type {
  CarbonFramePose,
  CarbonThemeMetrics,
} from "../CarbonStorageAccountingTextGeometry";

const STROKE_HALF = 0.5;
const PERSON_SCALE = 42 / 48;

const STATIC_EQUIPMENT_BOXES: readonly StockObstacleBox[] = [
  { xMin: 50 - STROKE_HALF, xMax: 50 + STROKE_HALF, yMin: 290, yMax: 412.5 },
  {
    xMin: 50 - STROKE_HALF,
    xMax: 475,
    yMin: 412 - STROKE_HALF,
    yMax: 412 + STROKE_HALF,
  },
  { xMin: 204.5, xMax: 297.5, yMin: 283.5, yMax: 370.5 },
  { xMin: 272.5, xMax: 287.5, yMin: 346.5, yMax: 361.5 },
];

function _getStaticPhysicalObstacles(
  input: Readonly<Input>,
  metrics: Readonly<CarbonThemeMetrics>,
): StockObstacleBox[] {
  const { defaultHalf, heavyHalf, intakeHalf, personStrokeHalf } = metrics;
  const vesselBox: StockObstacleBox = {
    xMin: 275 - defaultHalf,
    xMax: 445 + defaultHalf,
    yMin: 438 - defaultHalf,
    yMax: 520 + defaultHalf,
  };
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
    ...STATIC_EQUIPMENT_BOXES,
    { xMin: 70, xMax: 245, yMin: 360 - intakeHalf, yMax: 360 + intakeHalf },
    vesselBox,
    ...viewBoxes,
    personBox,
  ];
}

function _getAnimatedRibbonsAndArm(
  pose: Readonly<CarbonFramePose>,
  metrics: Readonly<CarbonThemeMetrics>,
): StockObstacleBox[] {
  const { cueProgress, transferProgress } = pose;
  const { emphasisHalf, retainedHalf, releasedHalf } = metrics;
  const handX = 174 + (280 - 174) * cueProgress;
  const handY = 337 + (354 - 337) * cueProgress;
  const elbowY = 330 + (339 - 330) * cueProgress;
  const armBox: StockObstacleBox = {
    xMin: 150 - emphasisHalf,
    xMax: Math.max(210, handX) + Math.max(emphasisHalf, 3),
    yMin: 325 - emphasisHalf,
    yMax: Math.max(elbowY, handY) + Math.max(emphasisHalf, 3),
  };
  const retainedBoxes: StockObstacleBox[] =
    retainedHalf > 0
      ? [
          {
            xMin: 260 - retainedHalf,
            xMax: 260 + retainedHalf,
            yMin: 360,
            yMax: 360 + 105 * transferProgress + retainedHalf,
          },
          {
            xMin: 260 - retainedHalf,
            xMax: 260 + 85 * transferProgress,
            yMin: 360 + 105 * transferProgress - retainedHalf,
            yMax: 360 + 105 * transferProgress + retainedHalf,
          },
        ]
      : [];
  const releasedEndX = 260 + 260 * transferProgress;
  const releasedTopY = 360 - 90 * transferProgress;
  const releasedBoxes: StockObstacleBox[] =
    releasedHalf > 0
      ? [
          {
            xMin: 260,
            xMax: releasedEndX + releasedHalf,
            yMin: 360 - releasedHalf,
            yMax: 360 + releasedHalf,
          },
          {
            xMin: releasedEndX - releasedHalf,
            xMax: releasedEndX + releasedHalf,
            yMin: releasedTopY,
            yMax: 360 + releasedHalf,
          },
        ]
      : [];
  return [armBox, ...retainedBoxes, ...releasedBoxes];
}

/** Collects static equipment and animated physical flow obstacles for poses. */
export function getCarbonPhysicalObstacles(
  input: Readonly<Input>,
  timeline: readonly CarbonFramePose[],
  metrics: Readonly<CarbonThemeMetrics>,
): StockObstacleBox[] {
  return [
    ..._getStaticPhysicalObstacles(input, metrics),
    ...timeline.flatMap((pose) => {
      return _getAnimatedRibbonsAndArm(pose, metrics);
    }),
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
  const netBracket: StockObstacleBox[] = input.showNetAccounting
    ? [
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
      ]
    : [];
  return [...rightBracket, ...emissionRibbons, ...netBracket];
}
