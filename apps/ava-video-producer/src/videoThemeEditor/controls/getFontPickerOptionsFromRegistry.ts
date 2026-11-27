import { CURATED_FONT_INSTANCES } from "../../videoTheme/videoFontRegistry/CuratedFontInstances";
import {
  VIDEO_FONT_IDS,
  VIDEO_FONT_REGISTRY,
  VIDEO_FONT_SCHEMA_IDS,
  VideoFonts,
  type VideoFontId,
} from "../../videoTheme/videoFontRegistry/VideoFonts";

/** One font option presented by `FontValueControl`. */
export type FontPickerOption = {
  value: string;
  label: string;
  fontId: VideoFontId;
};

function _formatCuratedFontLabel(fontId: VideoFontId): string {
  const font = VIDEO_FONT_REGISTRY[fontId];
  const instances = CURATED_FONT_INSTANCES.filter((instance) => {
    return instance.fontId === fontId;
  });
  const weights = [
    ...new Set(
      instances.map((entry) => {
        return entry.font.weight;
      }),
    ),
  ]
    .sort((left, right) => {
      return left - right;
    })
    .join("/");
  const hasTabular =
    instances.length > 0 &&
    instances.every((instance) => {
      return instance.font.features.tabular;
    });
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
  if (!currentValue) {
    return undefined;
  }
  if (Object.hasOwn(VIDEO_FONT_REGISTRY, currentValue)) {
    return currentValue as VideoFontId;
  }
  return VideoFonts.getVideoFontIdFromStack(currentValue);
}

/**
 * Derives font picker options from admitted registry families, exact curated
 * weights, and supported figure features while distinguishing classic Figtree
 * from measured Figtree Studio.
 */
export function getFontPickerOptionsFromRegistry(
  options: Readonly<{
    kind: "fontFamily" | "fontStack";
    admittedFontIds?: readonly VideoFontId[];
    themeFontIds?: readonly VideoFontId[];
    currentValue?: string;
  }>,
): readonly FontPickerOption[] {
  const admitted = new Set<VideoFontId>(
    options.admittedFontIds ?? VIDEO_FONT_IDS,
  );
  const themeFonts = new Set<VideoFontId>(options.themeFontIds ?? []);
  const currentId = _getFontIdFromCurrentValue(options.currentValue);
  return VIDEO_FONT_SCHEMA_IDS.filter((fontId) => {
    return (
      admitted.has(fontId) || themeFonts.has(fontId) || fontId === currentId
    );
  }).map((fontId) => {
    const font = VIDEO_FONT_REGISTRY[fontId];
    return {
      fontId,
      value: options.kind === "fontStack" ? font.stack : fontId,
      label: _formatFontOptionLabel(fontId),
    };
  });
}
