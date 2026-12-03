import { prop, propEq } from "@avandar/utils";
import { CuratedFontInstances } from "../../videoTheme/videoFontRegistry/CuratedFontInstances";
import {
  VIDEO_FONT_IDS,
  VIDEO_FONT_REGISTRY,
  VIDEO_FONT_SCHEMA_IDS,
  VideoFonts,
  type VideoFontId,
} from "../../videoTheme/videoFontRegistry/VideoFonts";

type FontPickerOptions = {
  kind: "fontFamily" | "fontStack";
  admittedFontIds?: readonly VideoFontId[];
  themeFontIds?: readonly VideoFontId[];
  currentValue?: string;
  /** Restricts choices to measured fonts compatible with motion graphics. */
  requireGraphicMeasured?: boolean;
};

function _formatCuratedFontLabel(fontId: VideoFontId): string {
  const font = VIDEO_FONT_REGISTRY[fontId];
  const instances = CuratedFontInstances.all.filter(propEq("fontId", fontId));
  const weights = [...new Set(instances.map(prop("font.weight")))]
    .sort((left, right) => {
      return left - right;
    })
    .join("/");
  const hasTabular =
    instances.length > 0 && instances.every(prop("font.features.tabular"));
  const parts = [
    "Measured",
    ...(weights ? [weights] : []),
    ...(hasTabular ? ["tabular"] : []),
  ];
  return `${font.label} (${parts.join(" · ")})`;
}

function _formatFontOptionLabel(fontId: VideoFontId): string {
  const font = VIDEO_FONT_REGISTRY[fontId];
  if (font.source === "curated") {
    return _formatCuratedFontLabel(fontId);
  }
  return font.measured
    ? `${font.label} (Classic, measured widths)`
    : `${font.label} (Classic, stage only)`;
}

function _getFontIdFromCurrentValue(
  currentValue: string | undefined,
): VideoFontId | undefined {
  return !currentValue
    ? undefined
    : VideoFonts.isVideoFontId(currentValue)
      ? currentValue
      : VideoFonts.getVideoFontIdFromStack(currentValue);
}

/**
 * Derives font picker options from admitted registry families, exact curated
 * weights, and supported figure features while distinguishing classic Figtree
 * from measured Figtree Studio.
 */
export function getFontPickerOptionsFromRegistry(
  options: Readonly<FontPickerOptions>,
): Array<{ value: string; label: string; fontId: VideoFontId }> {
  const admitted = new Set<VideoFontId>(
    options.admittedFontIds ?? VIDEO_FONT_IDS,
  );
  const themeFonts = new Set<VideoFontId>(options.themeFontIds ?? []);
  const currentId = _getFontIdFromCurrentValue(options.currentValue);
  return VIDEO_FONT_SCHEMA_IDS.filter((fontId) => {
    const isAdmitted =
      admitted.has(fontId) || themeFonts.has(fontId) || fontId === currentId;
    if (!isAdmitted) {
      return false;
    }
    if (options.requireGraphicMeasured && fontId !== currentId) {
      return VIDEO_FONT_REGISTRY[fontId].measured;
    }
    return true;
  }).map((fontId) => {
    const font = VIDEO_FONT_REGISTRY[fontId];
    return {
      fontId,
      value: options.kind === "fontStack" ? font.stack : fontId,
      label: _formatFontOptionLabel(fontId),
    };
  });
}
