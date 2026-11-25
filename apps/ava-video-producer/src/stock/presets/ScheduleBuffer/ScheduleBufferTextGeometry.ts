import { propEq } from "@avandar/utils";
import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ScheduleBuffer.schema";

/** Stock preset identity for Schedule Buffer text slots. */
export const SCHEDULE_BUFFER_ITEM = "schedule-buffer";

/** Half of the literal 1 px SVG stroke on task, reserve, and leader shapes. */
export const SCHEDULE_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-width and label card radius for Schedule Buffer. */
export type ScheduleThemeMetrics = {
  defaultHalf: number;
  cellRadius: number;
};

type ScheduleTaskPose = {
  x: number;
  width: number;
};

/** Visibility and bar geometry for Schedule Buffer at one loop frame. */
export type ScheduleFramePose = {
  frame: number;
  rootVisible: boolean;
  interruptionVisible: boolean;
  taskVisible: readonly boolean[];
  tasks: readonly ScheduleTaskPose[];
  delayX: number;
  delayY: number;
  delayWidth: number;
  reserveX: number;
  reserveWidth: number;
};

type ScheduleDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type ScheduleSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _getProgress(
  theme: ResolvedVideoTheme,
  kind: "travel" | "reveal",
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind,
    frame,
    startFrame,
    authoredFrames,
  });
}

/** Returns scaled default half-stroke and label-card corner radius. */
export function getScheduleThemeMetrics(
  theme: ResolvedVideoTheme,
): ScheduleThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    cellRadius: scales.corner(theme.semantic.corner.cell),
  };
}

/** Creates a non-text neighbor identity for Schedule Buffer diagnostics. */
export function createScheduleNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SCHEDULE_BUFFER_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel/reveal motion diagnostics. */
export function getScheduleSlotDiagnostic(
  options: Readonly<ScheduleDiagnosticOptions>,
): ScheduleSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel", "reveal"],
    neighbors: [motionNeighbor],
  });
}

/**
 * Enumerates every tenth-step formatted reserve readout `remaining.toFixed(1)`
 * reachable during the interruption travel (at most 41 distinct strings).
 */
export function getScheduleReserveWitnesses(input: Readonly<Input>): string[] {
  const minTenths = (input.reserveUnits - input.interruption.duration) * 10;
  const maxTenths = input.reserveUnits * 10;
  return Array.from(
    { length: maxTenths - minTenths + 1 },
    (_unused, offset) => {
      return Number(((minTenths + offset) / 10).toFixed(1)).toString();
    },
  );
}

function _getTaskUnitStarts(tasks: Input["tasks"]): number[] {
  return tasks.reduce<number[]>((starts, _task, index) => {
    const previousStart = index === 0 ? 0 : starts[index - 1];
    const previousDuration = index === 0 ? 0 : tasks[index - 1].duration;
    return [...starts, previousStart + previousDuration];
  }, []);
}

type ScheduleTimelineParameters = {
  input: Input;
  theme: ResolvedVideoTheme;
  taskStagger: number;
  revealAuthored: number;
  taskUnits: number;
  scale: number;
  interruptionIndex: number;
  unitStarts: readonly number[];
  delayWidth: number;
};

function _getFrameTaskPoses(
  params: Readonly<ScheduleTimelineParameters>,
  progress: number,
): ScheduleTaskPose[] {
  const { input, scale, interruptionIndex, unitStarts, delayWidth } = params;
  return input.tasks.map((task, index) => {
    return {
      x:
        40 +
        unitStarts[index] * scale +
        (index > interruptionIndex ? delayWidth * progress : 0),
      width: task.duration * scale,
    };
  });
}

function _buildFramePose(
  params: Readonly<ScheduleTimelineParameters>,
  frame: number,
): ScheduleFramePose {
  const {
    input,
    theme,
    taskStagger,
    revealAuthored,
    taskUnits,
    scale,
    interruptionIndex,
    delayWidth,
  } = params;
  const rootVisible =
    _getProgress(theme, "reveal", frame, 12, revealAuthored) > 0;
  const progress = _getProgress(theme, "travel", frame, 74, 44);
  const tasks = _getFrameTaskPoses(params, progress);
  const afterTask = tasks[interruptionIndex];
  return {
    frame,
    rootVisible,
    interruptionVisible:
      rootVisible && _getProgress(theme, "reveal", frame, 44, 30) > 0,
    taskVisible: input.tasks.map((_task, index) => {
      return (
        rootVisible &&
        _getProgress(
          theme,
          "reveal",
          frame,
          12 + index * taskStagger,
          revealAuthored,
        ) > 0
      );
    }),
    tasks,
    delayX: afterTask.x + afterTask.width,
    delayY: _mix(progress, 230, 310),
    delayWidth,
    reserveX: 40 + taskUnits * scale + delayWidth * progress,
    reserveWidth:
      (input.reserveUnits - input.interruption.duration * progress) * scale,
  };
}

/** Samples task, reserve, and interruption visibility and bars per frame. */
export function getScheduleTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ScheduleFramePose[] {
  const { motion } = theme.semantic;
  const scales = createVideoMotionScalesFromTokens(motion);
  const taskUnits = input.tasks.reduce((total, task) => {
    return total + task.duration;
  }, 0);
  const scale = 880 / (taskUnits + input.reserveUnits);
  const params: ScheduleTimelineParameters = {
    input,
    theme,
    taskStagger: scales.scaleStagger(5),
    revealAuthored: motion.reveal.duration ?? motion.panel,
    taskUnits,
    scale,
    interruptionIndex: input.tasks.findIndex(
      propEq("id", input.interruption.afterTaskId),
    ),
    unitStarts: _getTaskUnitStarts(input.tasks),
    delayWidth: input.interruption.duration * scale,
  };
  return LOOP_FRAMES.map((frame) => {
    return _buildFramePose(params, frame);
  });
}
