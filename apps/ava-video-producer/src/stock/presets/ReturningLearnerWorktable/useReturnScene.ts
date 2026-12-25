import { Motion } from "../../../motion";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getWayPoint } from "./getWayPoint";
import { RETURN_CUES } from "./returnCues.constants";
import { RETURN_PLACES } from "./returnPlaces.constants";
import type { Input } from "./ReturningLearnerWorktable.schema";

type Point = { x: number; y: number };

/** Where everybody and everything is in one frame. */
export type ReturnScene = {
  /** The period the learner is in. It changes when they arrive. */
  stage: keyof Input["periodLabels"];
  /** How far the learner and the sheets are from the desk. */
  way: Point;
  teacherX: number;
  /** The teacher's left hand. */
  hand: Point;
  /** The tasks that show, by their order in the input. */
  tasks: Point[];
};

const { task, teacher } = RETURN_PLACES;
/** How high a task is held before it is laid down. */
const LIFT = 22;
/** Where the hand hangs beside the teacher. */
const REST = { x: -12, y: 6 };
/** The frames around a contact on which the teacher's moves meet. */
const BEFORE = { arrive: 6, reach: 7, hold: 5 };
const AFTER = { letGo: 1, leave: 2 };
/** How long the teacher walks at the usual tempo, if no task is nearer. */
const WALK = 6;

/** How far a move is from its first frame to its last one. */
type GetProgress = (span: Readonly<{ from: number; to: number }>) => number;
type Moves = { cues: readonly number[]; getProgress: GetProgress };
type Walk = Moves & {
  /** How many frames the walk to the next place takes. */
  walk: number;
};

/** The middle of the place of a task on the table. */
function _getSlotX(index: number): number {
  return task.x + index * task.step;
}

/** The tasks up to the frame, each on its way down or on the table. */
function _getTasks({
  cues,
  frame,
  getProgress,
}: Readonly<Moves & { frame: number }>): ReturnScene["tasks"] {
  return cues
    .filter((contact) => {
      return frame >= contact - BEFORE.hold;
    })
    .map((contact, index) => {
      const lowered = getProgress({
        from: contact - BEFORE.hold,
        to: contact,
      });
      return {
        x: _getSlotX(index),
        y: task.y - LIFT * (1 - lowered),
      };
    });
}

/** The teacher walks on to the next place after each contact. */
function _getTeacherX({ cues, getProgress, walk }: Readonly<Walk>): number {
  return cues.reduce((x, contact, index) => {
    const from =
      index === 0 ? RETURN_CUES.approach : cues[index - 1] + AFTER.leave;
    return Motion.mix({
      t: getProgress({
        from,
        to: Math.min(contact - BEFORE.arrive, from + walk),
      }),
      from: x,
      to: _getSlotX(index) + teacher.beside,
    });
  }, teacher.homeX);
}

/** The hand holds a task until it lies there, and stays on the last one. */
function _getHand({
  cues,
  frame,
  getProgress,
  tasks,
  teacherX,
}: Readonly<
  Moves & Pick<ReturnScene, "tasks" | "teacherX"> & { frame: number }
>): Point {
  const rest = { x: teacherX + REST.x, y: teacher.y + REST.y };
  const active =
    cues.filter((contact) => {
      return frame >= contact - BEFORE.reach;
    }).length - 1;
  if (active < 0) {
    return rest;
  }
  const contact = cues[active];
  const reached = getProgress({
    from: contact - BEFORE.reach,
    to: contact - BEFORE.hold,
  });
  const released =
    active === cues.length - 1
      ? 0
      : getProgress({
          from: contact + AFTER.letGo,
          to: contact + AFTER.leave,
        });
  const t = reached * (1 - released);
  const gripX = _getSlotX(active) + task.width / 2;
  const gripY = tasks[active]?.y ?? task.y - LIFT;
  return {
    x: Motion.mix({ t, from: rest.x, to: gripX }),
    y: Motion.mix({ t, from: rest.y, to: gripY }),
  };
}

/** Moves the group, the teacher and each task from one list of contacts. */
export function useReturnScene({
  frame,
  numTasks,
}: Readonly<{ frame: number; numTasks: number }>): ReturnScene {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  const getProgress: GetProgress = (span) => {
    return getSteadyProgress({ ...span, frame, easing });
  };
  const { leave, away, back, desk, contacts } = RETURN_CUES;
  const share =
    frame < back
      ? getProgress({ from: leave, to: away })
      : 1 - getProgress({ from: back, to: desk });
  const moves = { cues: contacts.slice(0, numTasks), getProgress };
  const tasks = _getTasks({ ...moves, frame });
  const teacherX = _getTeacherX({ ...moves, walk: motion.scale(WALK) });
  return {
    stage: frame < away ? "before" : frame < desk ? "interruption" : "return",
    way: getWayPoint(share),
    teacherX,
    hand: _getHand({ ...moves, frame, tasks, teacherX }),
    tasks,
  };
}
