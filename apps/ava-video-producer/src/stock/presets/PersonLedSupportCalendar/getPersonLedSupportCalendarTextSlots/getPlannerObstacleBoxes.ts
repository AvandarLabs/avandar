import {
  PLANNER_UNIT_HALF_STROKE,
  getPlannerCellBox,
  type PlannerCellBox,
  type PlannerFramePose,
  type PlannerThemeMetrics,
} from "../PersonLedSupportCalendarTextGeometry";
import {
  getPlannerPolylineObstacles,
  getPlannerRectBorderBoxes,
  type PlannerPoseObstacles,
} from "./getPlannerSegmentObstacles";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PersonLedSupportCalendar.schema";

/** Options controlling which planner shapes are included for one pose. */
export type PlannerPoseObstacleOptions = {
  input: Input;
  pose: PlannerFramePose;
  metrics: PlannerThemeMetrics;
  panelMode: "solid" | "borders" | "none";
  includeGridCells: boolean;
  includeExistingCards?: boolean;
  excludeExistingIndex?: number;
  includeSupportCard: boolean;
};

function _getPersonGlyphBoxes(personHalf: number): StockObstacleBox[] {
  return [
    {
      xMin: 90 - personHalf,
      xMax: 123 + personHalf,
      yMin: 98.5 - personHalf,
      yMax: 166 + personHalf,
    },
    {
      xMin: 850 - personHalf,
      xMax: 893.5 + personHalf,
      yMin: 98.5 - personHalf,
      yMax: 166 + personHalf,
    },
  ];
}

function _getGridStrokeBoxes(input: Readonly<Input>): StockObstacleBox[] {
  const half = PLANNER_UNIT_HALF_STROKE;
  const columnWidth = 540 / input.days.length;
  const rowHeight = 228 / input.timeBands.length;
  const verticals = Array.from(
    { length: input.days.length + 1 },
    (_unused, column) => {
      const lineX = 240 + column * columnWidth;
      return {
        xMin: lineX - half,
        xMax: lineX + half,
        yMin: 214 - half,
        yMax: 442 + half,
      };
    },
  );
  const horizontals = Array.from(
    { length: input.timeBands.length + 1 },
    (_unused, row) => {
      const lineY = 214 + row * rowHeight;
      return {
        xMin: 240 - half,
        xMax: 780 + half,
        yMin: lineY - half,
        yMax: lineY + half,
      };
    },
  );
  return [...verticals, ...horizontals];
}

function _getExistingCardBoxes(
  input: Readonly<Input>,
  defaultHalf: number,
  excludeIndex?: number,
): StockObstacleBox[] {
  return input.commitments.flatMap((commitment, index) => {
    if (commitment.kind !== "existing" || index === excludeIndex) {
      return [];
    }
    const cell = getPlannerCellBox({ input, commitment, agreed: false });
    return [
      {
        xMin: cell.x - defaultHalf,
        xMax: cell.x + cell.width + defaultHalf,
        yMin: cell.y - defaultHalf,
        yMax: cell.y + cell.height + defaultHalf,
      },
    ];
  });
}

function _getAgreementObstacles(
  pose: Readonly<PlannerFramePose>,
  emphasisHalf: number,
): PlannerPoseObstacles {
  if (!pose.agreementMarkVisible) {
    return { boxes: [], segments: [] };
  }
  return getPlannerPolylineObstacles(
    [
      { x: 656, y: 490 },
      { x: 660, y: 494 },
      { x: 668, y: 484 },
    ],
    emphasisHalf,
  );
}

function _getHandCircleBoxes(
  pose: Readonly<PlannerFramePose>,
): StockObstacleBox[] {
  return [
    {
      xMin: pose.participantX - 6,
      xMax: pose.participantX + 6,
      yMin: pose.participantY - 6,
      yMax: pose.participantY + 6,
    },
    {
      xMin: pose.workerX - 6,
      xMax: pose.workerX + 6,
      yMin: pose.workerY - 6,
      yMax: pose.workerY + 6,
    },
  ];
}

function _getHandAndArmObstacles(
  pose: Readonly<PlannerFramePose>,
  metrics: Readonly<PlannerThemeMetrics>,
): PlannerPoseObstacles {
  const participantArm = getPlannerPolylineObstacles(
    [
      { x: 120, y: 136 },
      { x: 160, y: 191 },
      { x: pose.participantX, y: pose.participantY },
    ],
    metrics.heavyHalf,
  );
  const workerArm = getPlannerPolylineObstacles(
    [
      { x: 850, y: 136 },
      { x: 815, y: 191 },
      { x: pose.workerX, y: pose.workerY },
    ],
    metrics.heavyHalf,
  );
  const agreement = _getAgreementObstacles(pose, metrics.emphasisHalf);
  return {
    boxes: [
      ..._getPersonGlyphBoxes(metrics.personHalf),
      ..._getHandCircleBoxes(pose),
      ...participantArm.boxes,
      ...workerArm.boxes,
      ...agreement.boxes,
    ],
    segments: [
      ...participantArm.segments,
      ...workerArm.segments,
      ...agreement.segments,
    ],
  };
}

function _getSupportCardBoxes(
  pose: Readonly<PlannerFramePose>,
  defaultHalf: number,
  includeSupportCard: boolean,
): StockObstacleBox[] {
  if (!includeSupportCard) {
    return [];
  }
  const rect: PlannerCellBox = {
    x: pose.supportX,
    y: pose.supportY,
    width: pose.supportWidth,
    height: pose.supportHeight,
  };
  return pose.isProposal
    ? getPlannerRectBorderBoxes(rect, defaultHalf)
    : [
        {
          xMin: rect.x - defaultHalf,
          xMax: rect.x + rect.width + defaultHalf,
          yMin: rect.y - defaultHalf,
          yMax: rect.y + rect.height + defaultHalf,
        },
      ];
}

function _getSupportAndGhostObstacles(
  input: Readonly<Input>,
  pose: Readonly<PlannerFramePose>,
  metrics: Readonly<PlannerThemeMetrics>,
  includeSupportCard: boolean,
): PlannerPoseObstacles {
  const support = input.commitments.find((item) => {
    return item.kind === "support";
  });
  const ghostBoxes =
    pose.ghostVisible && support
      ? getPlannerRectBorderBoxes(
          getPlannerCellBox({ input, commitment: support, agreed: false }),
          PLANNER_UNIT_HALF_STROKE,
        )
      : [];
  const cardBoxes = _getSupportCardBoxes(
    pose,
    metrics.defaultHalf,
    includeSupportCard,
  );
  const connector = pose.isProposal
    ? getPlannerPolylineObstacles(
        [
          {
            x: pose.supportX + pose.supportWidth / 2,
            y: pose.supportY + pose.supportHeight,
          },
          { x: 224, y: 450 },
          { x: 224, y: 462 },
          { x: 236, y: 462 },
        ],
        metrics.outlineHalf,
      )
    : { boxes: [], segments: [] };
  return {
    boxes: [...ghostBoxes, ...cardBoxes, ...connector.boxes],
    segments: connector.segments,
  };
}

function _getPanelBoxes(
  panelMode: PlannerPoseObstacleOptions["panelMode"],
): StockObstacleBox[] {
  const panelRect: PlannerCellBox = { x: 180, y: 110, width: 620, height: 355 };
  if (panelMode === "none") {
    return [];
  }
  return panelMode === "solid"
    ? [
        {
          xMin: panelRect.x - PLANNER_UNIT_HALF_STROKE,
          xMax: panelRect.x + panelRect.width + PLANNER_UNIT_HALF_STROKE,
          yMin: panelRect.y - PLANNER_UNIT_HALF_STROKE,
          yMax: panelRect.y + panelRect.height + PLANNER_UNIT_HALF_STROKE,
        },
      ]
    : getPlannerRectBorderBoxes(panelRect, PLANNER_UNIT_HALF_STROKE);
}

/** Collects all planner graphic obstacles for one frame pose. */
export function getPlannerObstaclesForPose(
  options: Readonly<PlannerPoseObstacleOptions>,
): PlannerPoseObstacles {
  const {
    input,
    pose,
    metrics,
    panelMode,
    includeGridCells,
    includeExistingCards = true,
    excludeExistingIndex,
    includeSupportCard,
  } = options;
  const hands = _getHandAndArmObstacles(pose, metrics);
  const support = _getSupportAndGhostObstacles(
    input,
    pose,
    metrics,
    includeSupportCard,
  );
  return {
    boxes: [
      ..._getPanelBoxes(panelMode),
      ...(includeGridCells ? _getGridStrokeBoxes(input) : []),
      ...(includeExistingCards
        ? _getExistingCardBoxes(
            input,
            metrics.defaultHalf,
            excludeExistingIndex,
          )
        : []),
      ...hands.boxes,
      ...support.boxes,
    ],
    segments: [...hands.segments, ...support.segments],
  };
}
