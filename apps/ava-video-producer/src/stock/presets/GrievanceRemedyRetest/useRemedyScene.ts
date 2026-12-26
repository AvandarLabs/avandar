import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getObjectPose, type ObjectPose } from "./getObjectPose";
import {
  getRemedySchedule,
  type RemedySchedule,
  type Span,
} from "./getRemedySchedule";
import {
  ANSWER,
  BAG,
  COMPLAINT,
  getRestingHand,
  PART_PLACES,
  RESIDENT,
  WORKER,
  type Point,
} from "./remedyLayout.constants";
import type { Input } from "./GrievanceRemedyRetest.schema";

/** The frame the second try can be read on. */
const RESULT_FRAME = 108;
/** The frame the resident answers on. */
const ANSWER_FRAME = 120;
/** How far under the middle of the complaint the hand holds it. */
const GRIP = 14;
/** How far beside the answer's shape the hand stops. */
const ANSWER_REACH = 20;

/** The part that is not where it belongs, or is about to leave it. */
export type PartPose = Point & { isNew: boolean };

/** Everything that moves on one frame, and what has been found out by then. */
export type RemedyScene = {
  object: ObjectPose;
  /** Undefined while both parts are in the bag. */
  part: PartPose | undefined;
  complaint: Point | undefined;
  /** The hands at work. Whoever has none lets their arms hang. */
  hands: {
    try: { point: Point; isSecond: boolean } | undefined;
    complaint: Point | undefined;
    answer: Point | undefined;
    repair: Point | undefined;
  };
  /** What can be seen of the object by now. */
  objectState: Input["testResults"]["after"];
  response: Input["participantResponse"];
};

type Reading = {
  input: Input;
  schedule: RemedySchedule;
  /** How far a move has come, from 0 to 1. */
  read: (span: Span) => number;
};

function _mix({
  t,
  from,
  to,
}: Readonly<{ t: number; from: Point; to: Point }>): Point {
  return {
    x: Motion.mix({ t, from: from.x, to: to.x }),
    y: Motion.mix({ t, from: from.y, to: to.y }),
  };
}

/** A hand between its resting place and something else, unless it rests. */
function _getReach({
  progress,
  rest,
  target,
}: Readonly<{ progress: number; rest: Point; target: Point }>):
  | Point
  | undefined {
  return progress > 0
    ? _mix({ t: progress, from: rest, to: target })
    : undefined;
}

function _getTry({
  reading: { input, schedule, read },
  control,
}: Readonly<{
  reading: Reading;
  control: Point;
}>): RemedyScene["hands"]["try"] {
  const isTested = input.testResults.after !== "not-tested";
  const [first, second] = [schedule.firstTry, schedule.secondTry].map(
    ({ reach, back }) => {
      return read(reach) - read(back);
    },
  );
  const isSecond = isTested && second > 0;
  const point = _getReach({
    progress: isSecond ? second : first,
    rest: getRestingHand({ shoulder: RESIDENT, side: "right" }),
    target: control,
  });
  return point ? { point, isSecond } : undefined;
}

/** The part that is out of the bag, and the worker's hand on it. */
function _getRepair({
  input: { object },
  schedule: { repair },
  read,
}: Readonly<Reading>): { part: PartPose | undefined; hand: Point | undefined } {
  const place = PART_PLACES[object.kind];
  const rest = getRestingHand({ shoulder: WORKER, side: "left" });
  const [reached, removed, placed, returned] = [
    repair.reach,
    repair.remove,
    repair.place,
    repair.back,
  ].map(read);
  const isNew = placed > 0;
  const carried = _mix({
    t: isNew ? 1 - placed : removed,
    from: place,
    to: BAG,
  });
  return {
    part: removed === 1 && !isNew ? undefined : { ...carried, isNew },
    hand:
      removed > 0 && returned === 0
        ? carried
        : _getReach({ progress: reached - returned, rest, target: place }),
  };
}

function _getComplaint({
  input: { showComplaintMarker },
  schedule: { complaint },
  read,
}: Readonly<Reading>): { marker: Point | undefined; hand: Point | undefined } {
  const rest = getRestingHand({ shoulder: RESIDENT, side: "left" });
  const put = read(complaint.put);
  const grip = { x: COMPLAINT.x, y: COMPLAINT.y + GRIP };
  const carried = _mix({ t: put, from: rest, to: grip });
  const marker =
    showComplaintMarker && put > 0
      ? { x: carried.x, y: carried.y - GRIP }
      : undefined;
  return {
    marker,
    hand:
      marker &&
      _getReach({
        progress: put - read(complaint.back),
        rest,
        target: grip,
      }),
  };
}

/** The object, which only answers to a second press if there is one. */
function _getObject({ input, schedule, read }: Readonly<Reading>): ObjectPose {
  const { after } = input.testResults;
  return getObjectPose({
    kind: input.object.kind,
    first: read(schedule.firstTry.work),
    second: after === "not-tested" ? 0 : read(schedule.secondTry.work),
    isWorking: after === "functioning",
  });
}

/** The hand that points out an answer. It rests while there is none. */
function _getAnswerHand({
  reading: { schedule, read },
  response,
}: Readonly<{
  reading: Reading;
  response: RemedyScene["response"];
}>): Point | undefined {
  return response === "pending"
    ? undefined
    : _getReach({
        progress: read(schedule.answer),
        rest: getRestingHand({ shoulder: RESIDENT, side: "left" }),
        target: { x: ANSWER.x + ANSWER_REACH, y: ANSWER.y },
      });
}

/**
 * The remedy on one frame. The hands and what they hold are read from the same
 * moves, so an object only answers to a hand that is on it.
 */
export function useRemedyScene({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): RemedyScene {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { easing } = motion.travel;
  const reading: Reading = {
    input,
    schedule: getRemedySchedule(motion),
    read: (span) => {
      return getSteadyProgress({ frame, ...span, easing });
    },
  };
  const object = _getObject(reading);
  const response = frame < ANSWER_FRAME ? "pending" : input.participantResponse;
  const repair = _getRepair(reading);
  const complaint = _getComplaint(reading);
  return {
    object,
    part: repair.part,
    complaint: complaint.marker,
    hands: {
      try: _getTry({ reading, control: object.control }),
      complaint: complaint.hand,
      repair: repair.hand,
      answer: _getAnswerHand({ reading, response }),
    },
    objectState:
      frame < RESULT_FRAME ? "not-functioning" : input.testResults.after,
    response,
  };
}
