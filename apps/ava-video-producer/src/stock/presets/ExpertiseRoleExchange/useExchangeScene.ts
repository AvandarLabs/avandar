import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  BOARD,
  getRestingHand,
  getSeats,
  getTableMiddle,
  type Point,
  type Seat,
} from "./exchangeLayout.constants";
import {
  getExchangeSchedule,
  TOPIC_CUES,
  type ExchangeSchedule,
  type Span,
} from "./getExchangeSchedule";
import { getToolPose, type ToolPose } from "./getToolPose";
import type { Input } from "./ExpertiseRoleExchange.schema";

/** Everything that moves on one frame, and what it stands for. */
export type ExchangeScene = {
  seats: readonly [Seat, Seat];
  /** The seats of whoever shows the first and the second topic. */
  expertIndices: readonly [number, number];
  gripX: number;
  /** The inner hands, in the order of the seats. */
  hands: readonly [Point, Point];
  /** The tool on the board, undefined while the board is empty. */
  tool: ToolPose | undefined;
  /** Which topic is on: the first until the board has changed hands. */
  topicIndex: 0 | 1;
  /** How far what belongs to the first topic has gone again. */
  topicExit: number;
  toolExit: number;
  isPassing: boolean;
};

type Reading = {
  frame: number;
  schedule: ExchangeSchedule;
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

/** The first tool while it is shown, and the second one from its own cue on. */
function _getTools({
  topics,
  seats,
  expertIndices,
  reading: { schedule, read },
}: Readonly<{
  topics: Input["topics"];
  seats: readonly [Seat, Seat];
  expertIndices: readonly [number, number];
  reading: Reading;
}>): ToolPose[] {
  return schedule.demonstrations.map(({ gesture }, index) => {
    const { gripX, inward } = seats[expertIndices[index]];
    return getToolPose({
      kind: topics[index].demonstration,
      middle: gripX,
      inward,
      progress: read(gesture),
    });
  });
}

/** The hand of the first expert: tool, grip, meeting place, and home again. */
function _getGivingHand({
  seat,
  grip,
  hold,
  reading: { frame, schedule, read },
}: Readonly<{
  seat: Seat;
  grip: Point;
  hold: Point;
  reading: Reading;
}>): Point {
  const { demonstrations, putAway, release } = schedule;
  const rest = getRestingHand(seat);
  if (frame <= putAway.from) {
    return _mix({ t: read(demonstrations[0].reach), from: rest, to: hold });
  }
  return frame <= release.from
    ? _mix({ t: read(putAway), from: hold, to: grip })
    : _mix({ t: read(release), from: grip, to: rest });
}

/** The hand of the second expert: from rest to the grip, then to the tool. */
function _getReceivingHand({
  seat,
  grip,
  hold,
  reading: { frame, schedule, read },
}: Readonly<{
  seat: Seat;
  grip: Point;
  hold: Point;
  reading: Reading;
}>): Point {
  const { handOver, demonstrations } = schedule;
  return frame < TOPIC_CUES[1]
    ? _mix({ t: read(handOver), from: getRestingHand(seat), to: grip })
    : _mix({ t: read(demonstrations[1].reach), from: grip, to: hold });
}

/** Where the grip of the board is, between the two seats. */
function _getGripX({
  seats,
  expertIndices: [giver, receiver],
  reading: { schedule, read },
}: Readonly<{
  seats: readonly [Seat, Seat];
  expertIndices: readonly [number, number];
  reading: Reading;
}>): number {
  const meeting = getTableMiddle(seats);
  const [from, to] = [seats[giver].gripX, seats[receiver].gripX];
  return (
    from +
    read(schedule.handOver) * (meeting - from) +
    read(schedule.takeHome) * (to - meeting)
  );
}

/** Which topic is on, and how far the first one and its tool have gone. */
function _getTopicState({
  frame,
  schedule: { putAway, release },
  read,
}: Readonly<Reading>): Pick<
  ExchangeScene,
  "topicIndex" | "topicExit" | "toolExit"
> & {
  hasTool: boolean;
} {
  const [firstCue, secondCue] = TOPIC_CUES;
  return frame < secondCue
    ? {
        topicIndex: 0,
        topicExit: read(release),
        toolExit: read(putAway),
        hasTool: frame >= firstCue && frame < putAway.to,
      }
    : { topicIndex: 1, topicExit: 0, toolExit: 0, hasTool: true };
}

function useReading(frame: number): Reading {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { easing } = motion.travel;
  return {
    frame,
    schedule: getExchangeSchedule(motion),
    read: (span) => {
      return getSteadyProgress({ frame, ...span, easing });
    },
  };
}

/**
 * The exchange on one frame. Hands, tools and board are read from the same
 * seats and the same schedule, so a hand is always on what it moves.
 */
export function useExchangeScene({
  frame,
  input: { people, topics, tableArrangement },
}: Readonly<{ frame: number; input: Input }>): ExchangeScene {
  const reading = useReading(frame);
  const { handOver, takeHome, release } = reading.schedule;
  const seats = getSeats(tableArrangement);
  const giver = people.findIndex(propEq("id", topics[0].expertId));
  const receiver = 1 - giver;
  const expertIndices = [giver, receiver] as const;
  const gripX = _getGripX({ seats, expertIndices, reading });
  const tools = _getTools({ topics, seats, expertIndices, reading });
  const giving = _getGivingHand({
    seat: seats[giver],
    // The first hand lets go where both have met, and the board goes on.
    grip: {
      x: frame <= release.from ? gripX : getTableMiddle(seats),
      y: BOARD.gripY,
    },
    hold: tools[0].hold,
    reading,
  });
  const receiving = _getReceivingHand({
    seat: seats[receiver],
    grip: { x: gripX, y: BOARD.gripY },
    hold: tools[1].hold,
    reading,
  });
  const { hasTool, ...topicState } = _getTopicState(reading);
  return {
    seats,
    expertIndices,
    gripX,
    hands: giver === 0 ? [giving, receiving] : [receiving, giving],
    tool: hasTool ? tools[topicState.topicIndex] : undefined,
    ...topicState,
    isPassing: frame >= handOver.from && frame <= takeHome.to,
  };
}
