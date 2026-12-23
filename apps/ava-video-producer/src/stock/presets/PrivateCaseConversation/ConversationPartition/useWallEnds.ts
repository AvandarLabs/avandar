import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONVERSATION_LAYOUT } from "../PrivateCaseConversation.constants";
import { useConversationLine } from "../useConversationLine";

/** How far a hand-drawn line may end from where it should. */
const STRAY = 1.5;

/**
 * Where the wall ends over and under the doorway. A smooth wall ends right at
 * the opening. A hand-drawn one may stray and lean, so it ends a little
 * earlier and still leaves the whole opening free. The screen covers the wall
 * up to here, so no gap is left once it is closed.
 */
export function useWallEnds(): { upper: number; lower: number } {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const line = useConversationLine("wall");
  const { top, bottom } = CONVERSATION_LAYOUT.doorway;
  const recess = sketch.shape.roughness > 0 ? STRAY + line / 2 : 0;
  return { upper: top - recess, lower: bottom + recess };
}
