import { propEq } from "@avandar/utils";
import {
  RECOGNITION_PERSON_SCALE,
  RECOGNITION_TAIL_MITER_BOTTOM,
  RECOGNITION_UNIT_HALF_STROKE,
  getRecognitionObjectX,
  type RecognitionFramePose,
  type RecognitionThemeMetrics,
} from "../PeerContributionRecognitionTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PeerContributionRecognition.schema";

type RecognitionObstacleOptions = {
  input: Input;
  timeline: readonly RecognitionFramePose[];
  metrics: Readonly<RecognitionThemeMetrics>;
  isSlotVisible: (pose: Readonly<RecognitionFramePose>) => boolean;
  includeAcknowledgmentBox: boolean;
};

type ExchangePoseOptions = {
  input: Input;
  pose: Readonly<RecognitionFramePose>;
  metrics: Readonly<RecognitionThemeMetrics>;
  focusedX: number;
  includeAcknowledgmentBox: boolean;
};

const DRAWING_LEFT_EDGE = Math.hypot(45, 50);
const DRAWING_RIGHT_EDGE = Math.hypot(60, 50);
const DRAWING_LEFT_MITER_FACTOR = (DRAWING_LEFT_EDGE + 45) / 50;
const DRAWING_RIGHT_MITER_FACTOR = (DRAWING_RIGHT_EDGE + 60) / 50;
const DRAWING_TOP_MITER_FACTOR = (DRAWING_LEFT_EDGE + DRAWING_RIGHT_EDGE) / 105;

const NOTE_FOLD_BOX: StockObstacleBox = {
  xMin: 870 - RECOGNITION_UNIT_HALF_STROKE,
  xMax: 900,
  yMin: 30,
  yMax: 50 + RECOGNITION_UNIT_HALF_STROKE,
};

const SPOKEN_TAIL_BOX: StockObstacleBox = {
  xMin: 800 - RECOGNITION_UNIT_HALF_STROKE,
  xMax: 820 + RECOGNITION_UNIT_HALF_STROKE,
  yMin: 120,
  yMax: RECOGNITION_TAIL_MITER_BOTTOM,
};

const ACK_OUTER_BOX: StockObstacleBox = {
  xMin: 310 - RECOGNITION_UNIT_HALF_STROKE,
  xMax: 900 + RECOGNITION_UNIT_HALF_STROKE,
  yMin: 30 - RECOGNITION_UNIT_HALF_STROKE,
  yMax: 120 + RECOGNITION_UNIT_HALF_STROKE,
};

function _getPersonGlyphBox(
  centerX: number,
  personStrokeHalf: number,
): StockObstacleBox {
  return {
    xMin: centerX - 10 * RECOGNITION_PERSON_SCALE - personStrokeHalf,
    xMax: centerX + 10 * RECOGNITION_PERSON_SCALE + personStrokeHalf,
    yMin: 300 - 21 * RECOGNITION_PERSON_SCALE - personStrokeHalf,
    yMax: 300 + 25 * RECOGNITION_PERSON_SCALE + personStrokeHalf,
  };
}

function _getArmAndPointBoxes(
  pose: Readonly<RecognitionFramePose>,
  heavyHalf: number,
): StockObstacleBox[] {
  return [
    {
      xMin: Math.min(810, pose.handX) - heavyHalf,
      xMax: Math.max(810, pose.handX) + heavyHalf,
      yMin: Math.min(300, pose.handY) - heavyHalf,
      yMax: Math.max(300, pose.handY) + heavyHalf,
    },
    {
      xMin: pose.handX - 5,
      xMax: pose.handX + 5,
      yMin: pose.handY - 5,
      yMax: pose.handY + 5,
    },
    {
      xMin: pose.eyeX - 2.5,
      xMax: pose.eyeX + 2.5,
      yMin: 274.5,
      yMax: 279.5,
    },
  ];
}

function _getExchangeBoxesForPose(
  options: Readonly<ExchangePoseOptions>,
): StockObstacleBox[] {
  const { input, pose, metrics, focusedX, includeAcknowledgmentBox } = options;
  const peopleBoxes = pose.peopleGlyphsVisible
    ? [
        _getPersonGlyphBox(150, metrics.personStrokeHalf),
        _getPersonGlyphBox(810, metrics.personStrokeHalf),
      ]
    : [];
  const anchorBoxes: StockObstacleBox[] = pose.anchorVisible
    ? [
        {
          xMin: Math.min(165, focusedX + 80) - RECOGNITION_UNIT_HALF_STROKE,
          xMax: Math.max(165, focusedX + 80) + RECOGNITION_UNIT_HALF_STROKE,
          yMin: 330 - RECOGNITION_UNIT_HALF_STROKE,
          yMax: 340 + RECOGNITION_UNIT_HALF_STROKE,
        },
      ]
    : [];
  const ackBoxes: StockObstacleBox[] =
    includeAcknowledgmentBox && pose.responseVisible
      ? [
          ACK_OUTER_BOX,
          input.acknowledgment.form === "spoken"
            ? SPOKEN_TAIL_BOX
            : NOTE_FOLD_BOX,
        ]
      : [];
  return [
    ...peopleBoxes,
    ..._getArmAndPointBoxes(pose, metrics.heavyHalf),
    ...anchorBoxes,
    ...ackBoxes,
  ];
}

function _getArtifactBox(
  artifact: Input["contributions"][number]["artifact"],
  objectX: number,
  metrics: Readonly<RecognitionThemeMetrics>,
): StockObstacleBox {
  const { defaultHalf, repairHalf } = metrics;
  if (artifact === "guide") {
    return {
      xMin: objectX + 22,
      xMax: objectX + 132,
      yMin: 250 - RECOGNITION_UNIT_HALF_STROKE,
      yMax: 290 + RECOGNITION_UNIT_HALF_STROKE,
    };
  }
  if (artifact === "repair") {
    return {
      xMin: objectX + 35,
      xMax: objectX + 125,
      yMin: Math.min(250, 280 - repairHalf),
      yMax: Math.max(310, 280 + repairHalf),
    };
  }
  return {
    xMin: objectX + 25 - defaultHalf * DRAWING_LEFT_MITER_FACTOR,
    xMax: objectX + 130 + defaultHalf * DRAWING_RIGHT_MITER_FACTOR,
    yMin: 255 - defaultHalf * DRAWING_TOP_MITER_FACTOR,
    yMax: 305 + defaultHalf,
  };
}

function _getContributionBoxesForPose(
  input: Readonly<Input>,
  pose: Readonly<RecognitionFramePose>,
  metrics: Readonly<RecognitionThemeMetrics>,
): StockObstacleBox[] {
  const { defaultHalf } = metrics;
  return input.contributions.flatMap((item, index) => {
    if (!pose.objectsVisible[index]) {
      return [];
    }
    const objectX = getRecognitionObjectX(input.contributions.length, index);
    const bodyBox: StockObstacleBox = {
      xMin: objectX - defaultHalf,
      xMax: objectX + 160 + defaultHalf,
      yMin: 230 - defaultHalf,
      yMax: 330 + defaultHalf,
    };
    const artifactBox = _getArtifactBox(item.artifact, objectX, metrics);
    const tabBox: StockObstacleBox[] = input.showAuthorshipTab
      ? [
          {
            xMin: objectX + 4 - RECOGNITION_UNIT_HALF_STROKE,
            xMax: objectX + 154,
            yMin: 330,
            yMax: 344 + RECOGNITION_UNIT_HALF_STROKE,
          },
        ]
      : [];
    return [bodyBox, artifactBox, ...tabBox];
  });
}

/** Returns the top-right note fold obstacle box inside `AcknowledgmentBox`. */
export function getRecognitionNoteFoldBox(): StockObstacleBox {
  return NOTE_FOLD_BOX;
}

/**
 * Collects every person glyph, pointing arm, anchor line, acknowledgment
 * bubble, object body, artifact glyph, and authorship tab across `timeline`.
 */
export function getRecognitionObstacleBoxes(
  options: Readonly<RecognitionObstacleOptions>,
): StockObstacleBox[] {
  const { input, timeline, metrics, isSlotVisible, includeAcknowledgmentBox } =
    options;
  const visiblePoses = timeline.filter(isSlotVisible);
  if (visiblePoses.length === 0) {
    return [];
  }
  const focusedIndex = Math.max(
    0,
    input.contributions.findIndex(propEq("id", input.focusedContributionId)),
  );
  const focusedX = getRecognitionObjectX(
    input.contributions.length,
    focusedIndex,
  );
  return visiblePoses.flatMap((pose) => {
    return [
      ..._getExchangeBoxesForPose({
        input,
        pose,
        metrics,
        focusedX,
        includeAcknowledgmentBox,
      }),
      ..._getContributionBoxesForPose(input, pose, metrics),
    ];
  });
}
