import {
  FONT_METRIC_SCHEMA_VERSION,
  FONT_METRIC_ALGORITHM_VERSION,
} from "./textMetrics.constants";
import type { FontMetricRecord } from "./FontMetricRecord.types";
import type { TextIssue, TextStyle } from "./textMetrics.types";

function _isValidInstance(font: Readonly<FontMetricRecord>): boolean {
  return (
    font.style === "normal" &&
    font.schemaVersion === FONT_METRIC_SCHEMA_VERSION &&
    font.algorithmVersion === FONT_METRIC_ALGORITHM_VERSION &&
    [font.unitsPerEm, font.ascender, font.descender, font.capHeight].every(
      Number.isFinite,
    ) &&
    font.unitsPerEm > 0 &&
    font.ascender >= 0 &&
    font.descender >= 0 &&
    !font.features.kerning &&
    !font.features.ligatures &&
    !font.features.contextualAlternates &&
    !font.features.opticalSizing
  );
}

/** Rejects unsupported style requests before any geometry can be returned. */
export function getIssuesFromTextStyle(
  style: Readonly<TextStyle>,
): TextIssue[] {
  const invalid = (["fontSize", "lineHeight", "tracking"] as const).filter(
    (field) => {
      return (
        !Number.isFinite(style[field]) ||
        (field !== "tracking" && style[field] <= 0)
      );
    },
  );
  const issues: TextIssue[] = invalid.map((field) => {
    return { reason: "invalid-input", field };
  });
  if (style.profile !== "generic" || !_isValidInstance(style.font)) {
    issues.push({ reason: "unsupported-instance" });
  }
  if (
    Object.values(style.features ?? {}).some(Boolean) ||
    ![undefined, "normal", "tabular"].includes(style.figures) ||
    ![undefined, "none", "uppercase", "lowercase", "capitalize"].includes(
      style.textTransform,
    )
  ) {
    issues.push({ reason: "unsupported-feature" });
  }
  if (style.figures === "tabular" && !style.font.features.tabular) {
    issues.push({ reason: "unsupported-feature", field: "figures" });
  }
  return issues.map((issue) => {
    return {
      ...issue,
      fontId: style.font.fontId,
      instanceId: style.font.instanceId,
    };
  });
}
