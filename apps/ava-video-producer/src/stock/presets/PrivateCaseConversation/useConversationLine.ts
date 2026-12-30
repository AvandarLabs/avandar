import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/**
 * The theme's line for each part of the scene, and the widest it may get
 * before it runs into what stands next to it.
 */
const LINES = {
  /** Around both rooms, beside the wall and under the supporter's name. */
  room: { role: "hairline", widest: 5 },
  /** Around the meeting room once it is private. */
  privateRoom: { role: "default", widest: 12 },
  /** The wall between the rooms, no thicker than what closes the doorway. */
  wall: { role: "heavy", widest: 12 },
  /** The leaf of the door, which swings past the waiting chair. */
  door: { role: "default", widest: 6 },
  /** The edge of the screen's panel. */
  panel: { role: "hairline", widest: 5 },
  /** The folds of the screen, which are as wide as the wall. */
  screen: { role: "outline", widest: 6 },
  /** Both of the supporter's chairs, over their name. */
  chair: { role: "heavy", widest: 12 },
  /** Around what is said, with a tail down to the speaker's name. */
  speech: { role: "outline", widest: 5 },
} as const;

/**
 * How wide one part of the scene is drawn: as the theme says, as long as that
 * leaves everything next to it clear.
 */
export function useConversationLine(part: keyof typeof LINES): number {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { role, widest } = LINES[part];
  return Math.min(scales.stroke(stroke[role]), widest);
}
