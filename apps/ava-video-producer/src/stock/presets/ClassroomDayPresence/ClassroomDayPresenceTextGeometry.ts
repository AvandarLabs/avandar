import { propEq } from "@avandar/utils";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ClassroomDayPresence.schema";

/** Stock preset identity for Classroom Day Presence text slots. */
export const CLASSROOM_DAY_PRESENCE_ITEM = "classroom-day-presence";

/** Ordered summary keys shared by Classroom Day Presence totals. */
export const CLASSROOM_TOTAL_KEYS = [
  "present",
  "absent",
  "unknown",
  "roster",
] as const;

/** One summary key in the bottom Classroom Day Presence ledger. */
export type ClassroomTotalKey = (typeof CLASSROOM_TOTAL_KEYS)[number];

/** Persistent desk coordinates for one learner in the classroom scene. */
export type ClassroomDeskPosition = Readonly<{
  index: number;
  id: string;
  label: string;
  x: number;
  y: number;
}>;

/** Active day, reveal progress, and seat states at one loop frame. */
export type ClassroomFramePose = Readonly<{
  frame: number;
  activeIndex: number;
  transition: number;
  occupiedByLearner: readonly number[];
  unknownByLearner: readonly number[];
}>;

type ClassroomDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  textEffectRole?: "body" | "data" | "secondary";
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type ClassroomSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const HORSESHOE_SEATS = [
  { x: 120, y: 170 },
  { x: 120, y: 315 },
  { x: 260, y: 410 },
  { x: 406, y: 410 },
  { x: 552, y: 410 },
  { x: 698, y: 410 },
  { x: 840, y: 315 },
  { x: 840, y: 170 },
] as const;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getLearnerState(
  day: Input["days"][number],
  learnerId: string,
): Input["days"][number]["records"][number]["state"] {
  const record = day.records.find(propEq("learnerId", learnerId));
  return record ? record.state : "absent";
}

function _samplePose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  revealFrames: number,
  frame: number,
): ClassroomFramePose {
  const activeIndex =
    input.days.length === 3 && frame >= 98 ? 2 : frame >= 52 ? 1 : 0;
  const transition =
    activeIndex > 0
      ? getMotionEasingProgressFromTheme({
          theme,
          kind: "reveal",
          frame,
          startFrame: activeIndex === 1 ? 52 : 98,
          authoredFrames: revealFrames,
        })
      : 1;
  const previousDay = input.days[Math.max(0, activeIndex - 1)];
  const currentDay = input.days[activeIndex];
  const occupiedByLearner = input.learners.map((learner) => {
    const from = Number(
      _getLearnerState(previousDay, learner.id) === "present",
    );
    const to = Number(_getLearnerState(currentDay, learner.id) === "present");
    return from + (to - from) * transition;
  });
  const unknownByLearner = input.learners.map((learner) => {
    const from = Number(
      _getLearnerState(previousDay, learner.id) === "unknown",
    );
    const to = Number(_getLearnerState(currentDay, learner.id) === "unknown");
    return from + (to - from) * transition;
  });
  return {
    frame,
    activeIndex,
    transition,
    occupiedByLearner,
    unknownByLearner,
  };
}

/** Returns persistent desk coordinates for every learner in input order. */
export function getClassroomDeskPositionsFromInput(
  input: Readonly<Input>,
): ClassroomDeskPosition[] {
  return input.learners.map((learner, index) => {
    const seat =
      input.deskLayout === "horseshoe"
        ? HORSESHOE_SEATS[Math.round((index * 7) / (input.learners.length - 1))]
        : {
            x: 135 + (index % 4) * 230,
            y: 190 + Math.floor(index / 4) * 180,
          };
    return {
      index,
      id: learner.id,
      label: learner.label,
      x: seat.x,
      y: seat.y,
    };
  });
}

/** Returns formatted total strings for one summary column across all days. */
export function getClassroomDayTotalTexts(
  input: Readonly<Input>,
  key: ClassroomTotalKey,
): string[] {
  if (key === "roster") {
    return [String(input.learners.length)];
  }
  const texts = input.days.map((day) => {
    const count = day.records.filter(propEq("state", key)).length;
    return key === "present"
      ? `${count} / ${input.learners.length}`
      : String(count);
  });
  return [...new Set(texts)];
}

/** Creates a non-text neighbor identity for Classroom Day Presence slots. */
export function createClassroomNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CLASSROOM_DAY_PRESENCE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns text-effect, rough-box, rough-shape, or reveal diagnostics. */
export function getClassroomSlotDiagnostic(
  options: Readonly<ClassroomDiagnosticOptions>,
): ClassroomSlotDiagnostic | undefined {
  const { theme, textEffectRole, boxNeighbor, shapeNeighbor, motionNeighbor } =
    options;
  if (textEffectRole) {
    const role = theme.semantic.text.graphic[textEffectRole];
    if ((role.textShadow?.alpha ?? 0) > 0 || (role.glow?.opacity ?? 0) > 0) {
      return {
        unsupportedGeometry: "text-effect",
        unsupportedGeometryField: `text.graphic.${textEffectRole}`,
      };
    }
  }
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
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["reveal"],
    neighbors: [motionNeighbor],
  });
}

/** Samples active day and seat reveal poses across all 180 loop frames. */
export function getClassroomTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ClassroomFramePose[] {
  const { motion } = theme.semantic;
  const revealFrames = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    return _samplePose(input, theme, revealFrames, frame);
  });
}
