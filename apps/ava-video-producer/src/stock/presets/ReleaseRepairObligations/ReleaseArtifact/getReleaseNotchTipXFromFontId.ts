import {
  VIDEO_FONT_REGISTRY,
  type VideoFontId,
} from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { RELEASE_NOTCH } from "./ReleaseNotchGeometry.constants";

/**
 * The notch's tip offset for the data face that prints the issue ordinal,
 * read by the notch drawing and the ordinal's bounds alike.
 */
export function getReleaseNotchTipXFromFontId(fontId: VideoFontId): number {
  return VIDEO_FONT_REGISTRY[fontId].source === "curated"
    ? RELEASE_NOTCH.curatedTipX
    : RELEASE_NOTCH.tipX;
}
