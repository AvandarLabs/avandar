import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  GRIEVANCE_REMEDY_ITEM,
  createGrievanceNeighbor,
  getGrievanceSlotDiagnostic,
  getGrievanceThemeMetrics,
  getGrievanceTimelineFromTheme,
  type GrievanceFramePose,
  type GrievanceThemeMetrics,
} from "../GrievanceRemedyRetestTextGeometry";
import { getGrievanceClearanceRelations } from "./getGrievanceClearanceRelations";
import { getGrievanceObstacleBoxes } from "./getGrievanceObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../GrievanceRemedyRetest.schema";

type GrievanceSlotSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  hasBoxNeighbor: boolean;
  hasShapeNeighbor: boolean;
  isVisible: (frame: number) => boolean;
};

type GrievanceBuildContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly GrievanceFramePose[];
  metrics: GrievanceThemeMetrics;
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

const ALWAYS_VISIBLE = (): boolean => {
  return true;
};

function _spec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  placement: readonly [number, number, number, FitTextSize, number],
  neighbors: readonly [boolean, boolean],
  isVisible: (frame: number) => boolean = ALWAYS_VISIBLE,
): GrievanceSlotSpec {
  const [x, y, width, fontSize, maxLines] = placement;
  const [hasBoxNeighbor, hasShapeNeighbor] = neighbors;
  return {
    fieldPath,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
    hasBoxNeighbor,
    hasShapeNeighbor,
    isVisible,
  };
}

function _getHeaderSpecs(input: Readonly<Input>): GrievanceSlotSpec[] {
  return [
    _spec(
      ["labels", "example"],
      input.labels.example,
      [48, 38, 864, 18, 1],
      [false, false],
    ),
    _spec(
      ["people", "participant"],
      input.people.participant,
      [48, 130, 300, 14, 3],
      [false, true],
    ),
    _spec(
      ["people", "worker"],
      input.people.worker,
      [612, 130, 300, 14, 3],
      [false, true],
    ),
    _spec(
      ["object", "label"],
      input.object.label,
      [350, 165, 260, 16, 3],
      [true, true],
    ),
  ];
}

function _getStageSpecs(input: Readonly<Input>): GrievanceSlotSpec[] {
  const hasTest = input.testResults.after !== "not-tested";
  return [
    _spec(
      ["labels", "issue"],
      input.labels.issue,
      [48, 466, 260, 14, 3],
      [false, true],
    ),
    _spec(
      ["labels", "repair"],
      input.labels.repair,
      [350, 466, 260, 14, 3],
      [true, true],
      (frame) => {
        return frame >= 78;
      },
    ),
    ...(hasTest
      ? [
          _spec(
            ["labels", "test"],
            input.labels.test,
            [652, 466, 260, 14, 3],
            [false, true],
            (frame) => {
              return frame >= 88;
            },
          ),
        ]
      : []),
  ];
}

function _getResponseSpecs(input: Readonly<Input>): GrievanceSlotSpec[] {
  const pendingSpec = _spec(
    ["labels", "pending"],
    input.labels.pending,
    [80, 559, 832, 18, 2],
    [false, true],
    input.participantResponse === "pending"
      ? ALWAYS_VISIBLE
      : (frame) => {
          return frame < 120;
        },
  );
  if (input.participantResponse === "pending") {
    return [pendingSpec];
  }
  const finalField =
    input.participantResponse === "accepted" ? "accepted" : "notAccepted";
  return [
    pendingSpec,
    _spec(
      ["labels", finalField],
      input.labels[finalField],
      [80, 559, 832, 18, 2],
      [false, true],
      (frame) => {
        return frame >= 120;
      },
    ),
  ];
}

function _buildGrievanceSlot(
  context: Readonly<GrievanceBuildContext>,
  spec: Readonly<GrievanceSlotSpec>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const baseSlot = getStockLabelSlot(
    theme,
    GRIEVANCE_REMEDY_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
  const obstacles = timeline
    .filter((pose) => {
      return spec.isVisible(pose.frame);
    })
    .flatMap((pose) => {
      return getGrievanceObstacleBoxes(input, pose, metrics);
    });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getGrievanceSlotDiagnostic({
      theme,
      boxNeighbor: spec.hasBoxNeighbor
        ? createGrievanceNeighbor("remedy.objectBox", "sketch.box")
        : undefined,
      shapeNeighbor: spec.hasShapeNeighbor
        ? createGrievanceNeighbor("remedy.shape", "sketch.shape")
        : undefined,
      motionNeighbor: createGrievanceNeighbor(
        "remedy.motion",
        "motion.reveal.easing",
      ),
    }),
  };
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

/**
 * Declares every mounted header, actor, object, stage, and response text slot
 * for `grievance-remedy-retest` with 2D obstacle and neighbor clearance.
 */
export function getGrievanceRemedyRetestTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: GrievanceBuildContext = {
    input,
    theme,
    timeline: getGrievanceTimelineFromTheme(input, theme),
    metrics: getGrievanceThemeMetrics(theme),
  };
  const specs = [
    ..._getHeaderSpecs(input),
    ..._getStageSpecs(input),
    ..._getResponseSpecs(input),
  ];
  const slots = specs.map((spec) => {
    return _buildGrievanceSlot(context, spec);
  });
  return withStockTextClearance(
    slots,
    getGrievanceClearanceRelations(input),
  ).map(_clampClearedSlot);
}
