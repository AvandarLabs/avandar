import { VIDEO_FONT_REGISTRY } from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REQUEST_TAGS } from "./requestTag.constants";

/** The type step of the number on a credit's tag, and the largest one. */
const STEP = "10";
const LARGEST = 11.5;

/** The shape of every tag under the theme, and the size of its number. */
export type RequestTagLook =
  (typeof REQUEST_TAGS)[keyof typeof REQUEST_TAGS] & {
    numberSize: number;
  };

/** The tag for earmarked credits, requests and the legend. */
export function useRequestTag(): RequestTagLook {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const size = GraphicThemeHooks.useGraphicFontSize(STEP);
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     The tag has its own shape under fonts with measured letters. */
  const isCurated = VIDEO_FONT_REGISTRY[data.fontId].source === "curated";
  return {
    ...REQUEST_TAGS[isCurated ? "curated" : "legacy"],
    numberSize: Math.min(size, LARGEST),
  };
}
