import { CONVERSATION_LAYOUT } from "../PrivateCaseConversation.constants";

/** The sides of both rooms' outlines, with the wall between them. */
const { meeting, waiting } = CONVERSATION_LAYOUT.rooms;
const WALL = { left: meeting.x + meeting.width - 1, right: waiting.x + 1 };
/** The name is gone this far from the wall. */
const CLEARANCE = 5;
/** The way over which it fades. */
const FADE_DISTANCE = 8;

/**
 * How much of the supporter's name shows, from 0 to 1, when it is centered on
 * `x`. It fades out before it reaches the wall between the rooms and comes
 * back behind it, so it never runs across a line. Read by `SupporterLabel`.
 */
export function getSupporterLabelOpacity({
  x,
  width,
}: Readonly<{ x: number; width: number }>): number {
  const distance = Math.max(
    WALL.left - (x + width / 2),
    x - width / 2 - WALL.right,
  );
  return Math.min(1, Math.max(0, (distance - CLEARANCE) / FADE_DISTANCE));
}
