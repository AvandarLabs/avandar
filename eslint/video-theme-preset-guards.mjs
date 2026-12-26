import path from "node:path";

const PRESETS_DIRECTORY = "src/stock/presets/";

/** Import patterns banning the painters behind a font profile dispatch. */
export const PRESET_PAINTER_IMPORT_PATTERNS = [
  {
    group: [
      "**/ClassicFitText",
      "**/GenericFitText",
      "**/ClassicLiteralDataText",
      "**/GenericLiteralDataText",
      "**/GenericText",
      "**/ClassicFitText.tsx",
      "**/GenericFitText.tsx",
      "**/ClassicLiteralDataText.tsx",
      "**/GenericLiteralDataText.tsx",
      "**/GenericText.tsx",
    ],
    message:
      "Paint measured text through PaintedFitText, PaintedLiteralDataText or PaintedSvgText, which pick the painter from the layout.",
  },
];

/**
 * Selectors banning a preset from asking which font profile measured text, or
 * whether a font is curated, which is the same question.
 */
export const PRESET_PROFILE_SELECTORS = [
  {
    selector:
      "BinaryExpression[operator=/^[!=]==$/][right.value=/^(classic|generic)$/]:has(:matches(MemberExpression[property.name='profile'], ChainExpression > MemberExpression[property.name='profile']))",
    message:
      "Pass the measured layout to a Painted* component instead of reading its profile. A geometry fork Classic needs takes an exemption with its reason.",
  },
  {
    selector:
      "BinaryExpression[operator=/^[!=]==$/][right.value='curated']:has(:matches(MemberExpression[property.name='source'], ChainExpression > MemberExpression[property.name='source']))",
    message:
      "Give the fit hint its container for every font. Classic's wrapped layout ignores it. A geometry fork Classic needs takes an exemption with its reason.",
  },
];

/**
 * True for a preset file that is not a test. `no-preset-painter-imports` and
 * `no-preset-profile-branches` check these files.
 */
export function isGuardedPresetFile(appRelativeFile) {
  return (
    appRelativeFile.startsWith(PRESETS_DIRECTORY) &&
    !path.matchesGlob(appRelativeFile, "**/*.test.*") &&
    !path.matchesGlob(appRelativeFile, "**/__tests__/**")
  );
}
