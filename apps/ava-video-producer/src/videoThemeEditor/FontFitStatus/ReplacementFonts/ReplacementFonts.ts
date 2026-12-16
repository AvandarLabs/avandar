import {
  VIDEO_FONT_IDS,
  VIDEO_FONT_REGISTRY,
} from "../../../videoTheme/videoFontRegistry/VideoFonts";
import type {
  VideoFont,
  VideoFontId,
} from "../../../videoTheme/videoFontRegistry/VideoFonts";

function _listFontIds(isListed: (font: VideoFont) => boolean): VideoFontId[] {
  return VIDEO_FONT_IDS.filter((fontId) => {
    return isListed(VIDEO_FONT_REGISTRY[fontId]);
  });
}

const COMPACT_FONT_IDS = _listFontIds((font) => {
  return font.source === "curated" && font.spacing === "proportional";
});

/**
 * The fonts a one-click fix may switch to, best offer first. The editor shows
 * at most three fixes, so the order decides which fonts a user is offered.
 * `compact` and `broadCoverage` follow registry order. `measured` lists
 * proportional fonts only, and `measured` and `measuredMono` are grouped:
 * each puts its preferred group before the rest. A new font joins by its
 * registry fields, without an edit here.
 */
export const ReplacementFonts = {
  /** Narrow curated fonts, for text that needs more room. */
  compact: [...COMPACT_FONT_IDS] as readonly VideoFontId[],
  /** Every curated font, for a character the current font lacks. */
  broadCoverage: [
    ..._listFontIds((font) => {
      return font.source === "curated";
    }),
  ] as readonly VideoFontId[],
  /** Fonts motion graphics can measure, curated ones first. */
  measured: [
    ...COMPACT_FONT_IDS,
    ..._listFontIds((font) => {
      return (
        font.measured &&
        font.source !== "curated" &&
        font.spacing === "proportional"
      );
    }),
  ],
  /** Measured monospace fonts, then one compact font. */
  measuredMono: [
    ..._listFontIds((font) => {
      return font.measured && font.spacing === "monospace";
    }),
    ...COMPACT_FONT_IDS.slice(0, 1),
  ],
} as const;
