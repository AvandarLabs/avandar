import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";

/**
 * The outline of the room a caption belongs to, which its text must stay
 * inside, or undefined for a caption that belongs to neither. Read by
 * `PrivateCaseConversation`, `WaitingSpace` and `ConversationPersonLabel`.
 */
export function useConversationRoomFit(
  room: "meeting" | "waiting" | undefined,
): TextFitContainer | undefined {
  const radius = GraphicThemeHooks.useGraphicShapeScales().corner(20);
  if (!room) {
    return undefined;
  }
  return {
    left: room === "waiting" ? 650 : 48,
    top: 150,
    width: room === "waiting" ? 262 : 550,
    height: 380,
    radius,
    stroke: 0.5,
  };
}
