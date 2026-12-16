import {
  VIDEO_FONT_REGISTRY,
  type VideoFontId,
} from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { RELEASE_NOTCH } from "./ReleaseNotchGeometry.constants";

/**
 * Gets the notch's tip offset for the data face that prints the issue
 * ordinal. `ReleaseIssueNotch` draws the notch with it and
 * `getReleaseNotchBounds` fits the ordinal with it, so both use one shape.
 */
export function getReleaseNotchTipXFromFontId(fontId: VideoFontId): number {
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Curated digits are wider than Classic's and need a deeper notch. */
  return VIDEO_FONT_REGISTRY[fontId].source === "curated"
    ? RELEASE_NOTCH.curatedTipX
    : RELEASE_NOTCH.tipX;
}
