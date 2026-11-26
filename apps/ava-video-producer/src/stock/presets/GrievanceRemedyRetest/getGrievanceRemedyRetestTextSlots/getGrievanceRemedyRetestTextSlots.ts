import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  GRIEVANCE_REMEDY_ITEM,
  getGrievanceThemeMetrics,
  getGrievanceTimelineFromTheme,
} from "../GrievanceRemedyRetestTextGeometry";
import { clearGrievanceTextSlots } from "./clearGrievanceTextSlots";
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
  isVisible: (frame: number) => boolean;
};

const ALWAYS_VISIBLE = (): boolean => {
  return true;
};

function _createSpec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  placement: readonly [number, number, number, FitTextSize, number],
  isVisible: (frame: number) => boolean = ALWAYS_VISIBLE,
): GrievanceSlotSpec {
  const [x, y, width, fontSize, maxLines] = placement;
  return { fieldPath, text, x, y, width, fontSize, maxLines, isVisible };
}

function _getHeaderSpecs(input: Readonly<Input>): GrievanceSlotSpec[] {
  return [
    _createSpec(
      ["labels", "example"],
      input.labels.example,
      [48, 38, 864, 18, 1],
    ),
    _createSpec(
      ["people", "participant"],
      input.people.participant,
      [48, 130, 300, 14, 3],
    ),
    _createSpec(
      ["people", "worker"],
      input.people.worker,
      [612, 130, 300, 14, 3],
    ),
    _createSpec(
      ["object", "label"],
      input.object.label,
      [350, 165, 260, 16, 3],
    ),
  ];
}

function _getStageSpecs(input: Readonly<Input>): GrievanceSlotSpec[] {
  const hasTest = input.testResults.after !== "not-tested";
  return [
    _createSpec(["labels", "issue"], input.labels.issue, [48, 466, 260, 14, 3]),
    _createSpec(
      ["labels", "repair"],
      input.labels.repair,
      [350, 466, 260, 14, 3],
      (frame) => {
        return frame >= 78;
      },
    ),
    ...(hasTest
      ? [
          _createSpec(
            ["labels", "test"],
            input.labels.test,
            [652, 466, 260, 14, 3],
            (frame) => {
              return frame >= 88;
            },
          ),
        ]
      : []),
  ];
}

function _getResponseSpecs(input: Readonly<Input>): GrievanceSlotSpec[] {
  const pendingSpec = _createSpec(
    ["labels", "pending"],
    input.labels.pending,
    [80, 559, 832, 18, 2],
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
    _createSpec(
      ["labels", finalField],
      input.labels[finalField],
      [80, 559, 832, 18, 2],
      (frame) => {
        return frame >= 120;
      },
    ),
  ];
}

function _createBaseSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<GrievanceSlotSpec>,
): WrappedTextSlot {
  return getStockLabelSlot(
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
  const timeline = getGrievanceTimelineFromTheme(input, theme);
  const metrics = getGrievanceThemeMetrics(theme);
  const poseObstacles = timeline.map((pose) => {
    return {
      frame: pose.frame,
      obstacles: getGrievanceObstacleBoxes(input, pose, metrics),
    };
  });
  const specs = [
    ..._getHeaderSpecs(input),
    ..._getStageSpecs(input),
    ..._getResponseSpecs(input),
  ];
  const clearedTextSlots = withStockTextClearance(
    specs.map((spec) => {
      return _createBaseSlot(theme, spec);
    }),
    getGrievanceClearanceRelations(input),
  );
  return clearGrievanceTextSlots(
    clearedTextSlots.map((slot, index) => {
      const spec = specs[index];
      const obstacles = poseObstacles.flatMap((entry) => {
        return spec.isVisible(entry.frame) ? entry.obstacles : [];
      });
      return { slot, obstacles };
    }),
    theme,
  );
}
