import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** A step's last resting frame before it and the frame it is finished on. */
export type ConversationSpan = { from: number; to: number };

/** Every step of the scene. Each one starts after the last has ended. */
export type ConversationSchedule = {
  /** The participant asks to speak privately. */
  request: ConversationSpan;
  /** The worker agrees. */
  acknowledgement: ConversationSpan;
  standing: ConversationSpan;
  crossing: ConversationSpan;
  sitting: ConversationSpan;
  /** The door or screen closes behind the supporter. */
  closing: ConversationSpan;
  /** The meeting room stands out and the conversation goes on. */
  continuation: ConversationSpan;
};

/**
 * Each step's length at the standard tempo, and the frame it has to end by,
 * however slow the tempo.
 */
const STEPS: Readonly<
  Record<keyof ConversationSchedule, { length: number; latestEnd: number }>
> = {
  request: { length: 9, latestEnd: 24 },
  acknowledgement: { length: 7, latestEnd: 31 },
  standing: { length: 12, latestEnd: 43 },
  crossing: { length: 40, latestEnd: 83 },
  sitting: { length: 4, latestEnd: 87 },
  closing: { length: 22, latestEnd: 109 },
  continuation: { length: 2, latestEnd: 113 },
};

/** The last resting frame before each step that has a cue of its own. */
const CUES = {
  request: 13,
  acknowledgement: 24,
  standing: 31,
  crossing: 43,
  continuation: 111,
};

/**
 * Frames of every step under one theme's motion. What is said and the walk
 * start on their own cues, and a slow tempo lets a step run on only until the
 * next one starts. The supporter sits down as soon as they have reached the
 * chair, and the doorway begins to close as soon as they are seated. By then
 * they are clear of the opening and of the floor a door swings over, at every
 * tempo. Read by `getConversationSceneFromFrame`.
 */
export function getConversationScheduleFromMotion(
  motion: Pick<VideoMotion, "scale">,
): ConversationSchedule {
  const getSpan = ({
    step,
    from,
  }: Readonly<{
    step: keyof ConversationSchedule;
    from: number;
  }>): ConversationSpan => {
    const { length, latestEnd } = STEPS[step];
    return { from, to: Math.min(latestEnd, from + motion.scale(length)) };
  };
  const getCuedSpan = (step: keyof typeof CUES): ConversationSpan => {
    return getSpan({ step, from: CUES[step] });
  };
  const crossing = getCuedSpan("crossing");
  const sitting = getSpan({ step: "sitting", from: crossing.to });
  return {
    request: getCuedSpan("request"),
    acknowledgement: getCuedSpan("acknowledgement"),
    standing: getCuedSpan("standing"),
    crossing,
    sitting,
    closing: getSpan({ step: "closing", from: sitting.to }),
    continuation: getCuedSpan("continuation"),
  };
}
