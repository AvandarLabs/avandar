import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";

/** Fits curated captions to the room outline while Classic keeps its wrap. */
export function useConversationRoomFit(
  room: "meeting" | "waiting" | undefined,
): TextFitContainer | undefined {
  const radius = GraphicThemeHooks.useGraphicShapeScales().corner(20);
  const { fontId } = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  if (!room || VIDEO_FONT_REGISTRY[fontId].source !== "curated") {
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
