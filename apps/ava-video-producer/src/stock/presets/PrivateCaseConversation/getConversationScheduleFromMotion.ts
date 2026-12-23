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
 * Each step's last resting frame, its length at the standard tempo, and the
 * frame it has to end by, however slow the tempo.
 */
const STEPS: Readonly<
  Record<
    keyof ConversationSchedule,
    { from: number; length: number; latestEnd: number }
  >
> = {
  request: { from: 13, length: 9, latestEnd: 24 },
  acknowledgement: { from: 24, length: 7, latestEnd: 31 },
  standing: { from: 31, length: 12, latestEnd: 43 },
  crossing: { from: 43, length: 40, latestEnd: 83 },
  sitting: { from: 83, length: 4, latestEnd: 87 },
  closing: { from: 87, length: 22, latestEnd: 109 },
  continuation: { from: 111, length: 2, latestEnd: 113 },
};

/**
 * Frames of every step under one theme's motion. Each step starts on its own
 * cue, and a slow tempo lets it run on only until the next one starts. So the
 * supporter is always seated in the waiting room before the doorway begins to
 * close, and the reading hold is as long at every tempo. Read by
 * `getConversationSceneFromFrame`.
 */
export function getConversationScheduleFromMotion(
  motion: Pick<VideoMotion, "scale">,
): ConversationSchedule {
  const getSpan = (step: keyof ConversationSchedule): ConversationSpan => {
    const { from, length, latestEnd } = STEPS[step];
    return { from, to: Math.min(latestEnd, from + motion.scale(length)) };
  };
  return {
    request: getSpan("request"),
    acknowledgement: getSpan("acknowledgement"),
    standing: getSpan("standing"),
    crossing: getSpan("crossing"),
    sitting: getSpan("sitting"),
    closing: getSpan("closing"),
    continuation: getSpan("continuation"),
  };
}
