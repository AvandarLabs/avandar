import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCheckPlaceFromLead } from "./getCheckPlaceFromLead";
import { getMeetingFromInput } from "./getMeetingFromInput";
import { REUNION_CUES } from "./reunionCues.constants";
import { REUNION_PLACES } from "./reunionPlaces.constants";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./VoluntaryFamilyReunion.schema";

type Point = { x: number; y: number };
/** An arm from the elbow to the hand, seen from the person's own place. */
type Arm = { elbow: Point; hand: Point };

/** How one person stands on a frame. Arms are in canvas units. */
export type ReunionPose = {
  x: number;
  /** How far the feet are apart beyond a stand, either way. */
  stride: number;
  /** How far the person has turned to the others, from 0 to 1. */
  greeting: number;
  /** 1 for somebody who looks to the right. */
  side: 1 | -1;
  /** Whether a hand is on its way to the check or back. */
  isAccepting: boolean;
  rightArm: Arm;
  leftArm: Arm;
};

type Options = {
  input: Input;
  frame: number;
  groupIndex: number;
  index: number;
};

/** What a hand has to go before its contact, in frames, and after it. */
const REACH_FRAMES = 8;
const LOWER_FRAMES = 4;
const GREETING_FRAMES = 10;
/** The least part of the walk that a person who waits still has to walk. */
const LEAST_WALK_FRAMES = 28;
/** The way of one step, and how far it opens the legs. */
const STEP_LENGTH = 22;
const STEP_REACH = 7;
/** The first frame of a move already shows it. */
const LEAD = 0.25;

const REST: Arm = { elbow: { x: 7, y: -28 }, hand: { x: 10, y: -20 } };
/** The arm to the check goes up beside the head, not through it. */
const REACHING_ELBOW: Point = { x: 16, y: -39 };
const GREETINGS: Record<Input["greeting"], { front: Arm; back: Arm }> = {
  wave: {
    front: { elbow: { x: 16, y: -42 }, hand: { x: 22, y: -64 } },
    back: REST,
  },
  "open-arms": {
    front: { elbow: { x: 16, y: -42 }, hand: { x: 34, y: -36 } },
    back: { elbow: { x: 12, y: -34 }, hand: { x: 24, y: -32 } },
  },
};

function _mixArms({
  t,
  from,
  to,
}: Readonly<{ t: number; from: Arm; to: Arm }>): Arm {
  const mixPoint = (joint: keyof Arm): Point => {
    return {
      x: Motion.mix({ t, from: from[joint].x, to: to[joint].x }),
      y: Motion.mix({ t, from: from[joint].y, to: to[joint].y }),
    };
  };
  return { elbow: mixPoint("elbow"), hand: mixPoint("hand") };
}

/** An arm on one side of the person, on the canvas. */
function _placeArm({
  arm: { elbow, hand },
  x,
  way,
}: Readonly<{ arm: Arm; x: number; way: 1 | -1 }>): Arm {
  const place = (point: Point): Point => {
    return { x: x + way * point.x, y: REUNION_PLACES.person + point.y };
  };
  return { elbow: place(elbow), hand: place(hand) };
}

/** How far the lead's hand has gone to the check, 0 at rest. */
function _getReach({
  frame,
  groupIndex,
  motion,
}: Readonly<{
  frame: number;
  groupIndex: number;
  motion: VideoMotion;
}>): number {
  const { easing } = motion.travel;
  const contact = REUNION_CUES.agreed[groupIndex];
  return frame <= contact
    ? getSteadyProgress({
        frame,
        from: contact - Math.min(motion.whip, REACH_FRAMES),
        to: contact,
        easing,
      })
    : 1 -
        getSteadyProgress({
          frame,
          from: contact,
          to: contact + Math.min(motion.press.duration, LOWER_FRAMES),
          easing,
        });
}

/** Where the person is on the way, and how the legs stand there. */
function _getWalk({
  input,
  frame,
  groupIndex,
  index,
  motion,
}: Readonly<Options & { motion: VideoMotion }>): Pick<
  ReunionPose,
  "x" | "stride"
> {
  const { places, lastTurn } = getMeetingFromInput(input);
  const { start, end, turn } = places[groupIndex][index];
  const { held, arrived } = REUNION_CUES;
  const wait = Math.min(
    motion.stagger.list || 0,
    (arrived - held - LEAST_WALK_FRAMES) / Math.max(1, lastTurn),
  );
  const progress = getSteadyProgress({
    frame,
    from: held + 1 - LEAD + turn * wait,
    to: arrived - (lastTurn - turn) * wait,
    easing: motion.travel.easing,
  });
  const numSteps = Math.round(Math.abs(end - start) / STEP_LENGTH);
  return {
    x: Motion.mix({ t: progress, from: start, to: end }),
    stride: STEP_REACH * Math.sin(progress * numSteps * Math.PI),
  };
}

/** The place, the legs and both arms of one person on a frame. */
export function useReunionPose(options: Readonly<Options>): ReunionPose {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { input, frame, groupIndex, index } = options;
  const { x, stride } = _getWalk({ ...options, motion });
  const reach = index === 0 ? _getReach({ frame, groupIndex, motion }) : 0;
  const { arrived, greeted } = REUNION_CUES;
  const greeting = getSteadyProgress({
    frame,
    from: arrived + 1 - LEAD,
    to: Math.min(arrived + 1 + motion.scale(GREETING_FRAMES), greeted),
    easing: motion.travel.easing,
  });
  const side = groupIndex === 0 ? 1 : -1;
  const greet = (part: "front" | "back"): Arm => {
    const to = GREETINGS[input.greeting][part];
    return _mixArms({ t: greeting, from: REST, to });
  };
  const [right, left] =
    side === 1
      ? [greet("front"), greet("back")]
      : [greet("back"), greet("front")];
  const { contact } = getCheckPlaceFromLead(x);
  const reaching = {
    elbow: REACHING_ELBOW,
    hand: { x: contact.x - x, y: contact.y - REUNION_PLACES.person },
  };
  return {
    x,
    stride,
    greeting,
    side,
    isAccepting: reach > 0,
    rightArm: _placeArm({
      arm: _mixArms({ t: reach, from: right, to: reaching }),
      x,
      way: 1,
    }),
    leftArm: _placeArm({ arm: left, x, way: -1 }),
  };
}
