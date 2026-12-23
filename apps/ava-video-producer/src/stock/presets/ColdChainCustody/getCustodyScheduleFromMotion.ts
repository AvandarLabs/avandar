import { prop } from "@avandar/utils";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** The last resting frame before a move and the frame it is finished on. */
export type CustodySpan = { from: number; to: number };

/** The first frame something is seen on, and how long it takes to come in. */
export type CustodyCue = { at: number; length: number };

/** When everything on the custody route happens. */
export type CustodySchedule = {
  /** Each stop heading fading in. The legend comes with the first. */
  headings: CustodyCue[];
  /** Each container's row fading in. */
  rows: CustodyCue[];
  /** Each container's way to the second stop, and on to the last. */
  legs: CustodySpan[][];
  /**
   * Each container's facts, stop by stop. Their cue is the very frame the
   * container is in place there.
   */
  facts: CustodyCue[][];
  /** The arrival line, tallies and totals. */
  receipt: CustodyCue;
  /** The outlines around unresolved facts, coming and going. */
  emphasis: { rise: CustodyCue; fall: CustodySpan };
};

/** The theme's timing a schedule is made from. */
export type ScheduleMotion = Pick<
  VideoMotion,
  "scale" | "scaleStagger" | "reveal" | "chip"
>;

/** Complete before anything moves, with the facts of the first stop. */
const SETTING = { at: 12, end: 35 };
/** Each leg at its longest. The transport stop lies between the two. */
const LEGS = [
  { from: 35, length: 29 },
  { from: 80, length: 27 },
];
const NUM_STOPS = LEGS.length + 1;
/** The last container, or heading, follows the first by this much at most. */
const LONGEST_SPREAD = 8;
const LONGEST_FACTS = 6;
/** After the last arrival, which is on frame 115 at the latest. */
const RECEIPT = { at: 116, length: 8 };
/** Once every count is whole, and gone before any theme's loop fade. */
const EMPHASIS = { at: 124, gone: 133, length: 4 };

/**
 * What a theme asks for, up to a limit. A tempo of 0 takes forever, and
 * forever times nothing is no number: a theme that asks for that gets nothing.
 */
function _getCapped({
  themed,
  most,
}: Readonly<{ themed: number; most: number }>): number {
  return Number.isNaN(themed) ? 0 : Math.min(themed, most);
}

/** Things that come in one after another, all complete by a given frame. */
function _getWave({
  motion,
  numItems,
  stagger,
  end,
}: Readonly<{
  motion: ScheduleMotion;
  numItems: number;
  stagger: number;
  end: number;
}>): CustodyCue[] {
  const room = end - SETTING.at - stagger * (numItems - 1);
  const { duration } = motion.reveal;
  const length = _getCapped({ themed: duration, most: room });
  return Array.from({ length: numItems }, (_, index) => {
    return { at: SETTING.at + index * stagger, length };
  });
}

/** The theme's stagger, unless that would take the last item too long. */
function _getStagger({
  motion,
  numItems,
}: Readonly<{ motion: ScheduleMotion; numItems: number }>): number {
  const longest = LONGEST_SPREAD / Math.max(1, numItems - 1);
  return _getCapped({ themed: motion.scaleStagger(2), most: longest });
}

/** Every container's two legs, each as long as the theme's tempo makes it. */
function _getLegs({
  motion,
  numCrates,
  stagger,
}: Readonly<{
  motion: ScheduleMotion;
  numCrates: number;
  stagger: number;
}>): CustodySpan[][] {
  return Array.from({ length: numCrates }, (_, crate) => {
    return LEGS.map(({ from, length }) => {
      const start = from + crate * stagger;
      return {
        from: start,
        to: start + Math.min(length, motion.scale(length)),
      };
    });
  });
}

function _getEmphasis(motion: ScheduleMotion): CustodySchedule["emphasis"] {
  const { at, gone, length } = EMPHASIS;
  const blink = Math.min(length, motion.scale(length));
  return {
    rise: { at, length: blink },
    fall: { from: gone - blink, to: gone },
  };
}

/**
 * The frames of one theme's custody route. Cues hold still while a slower
 * tempo or a wider stagger only gets the time its step has, so the last
 * container is there by frame 115 and rests at least 14 frames on the way. A
 * contact is written down here once. Facts and counts read it from
 * `getCustodySceneFromFrame`.
 */
export function getCustodyScheduleFromMotion({
  motion,
  numCrates,
}: Readonly<{
  motion: ScheduleMotion;
  numCrates: number;
}>): CustodySchedule {
  const stagger = _getStagger({ motion, numItems: numCrates });
  const factsLength = _getCapped({ themed: motion.chip, most: LONGEST_FACTS });
  const rows = _getWave({
    motion,
    numItems: numCrates,
    stagger,
    end: SETTING.end - factsLength,
  });
  const legs = _getLegs({ motion, numCrates, stagger });
  return {
    headings: _getWave({
      motion,
      numItems: NUM_STOPS,
      stagger: _getStagger({ motion, numItems: NUM_STOPS }),
      end: SETTING.end,
    }),
    rows,
    legs,
    facts: rows.map(({ at, length }, crate) => {
      const arrivals = legs[crate].map(prop("to"));
      return [at + length, ...arrivals].map((contact) => {
        return { at: contact, length: factsLength };
      });
    }),
    receipt: {
      at: RECEIPT.at,
      length: Math.min(RECEIPT.length, motion.scale(RECEIPT.length)),
    },
    emphasis: _getEmphasis(motion),
  };
}
