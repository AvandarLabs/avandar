import { isDefined } from "@avandar/utils";
import {
  FONT_METRIC_ALGORITHM_VERSION,
  FONT_METRIC_SCHEMA_VERSION,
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
  const invalidDimensionIssues: TextIssue[] = (
    ["fontSize", "lineHeight", "tracking"] as const
  )
    .filter((field) => {
      return (
        !Number.isFinite(style[field]) ||
        (field !== "tracking" && style[field] <= 0)
      );
    })
    .map((field) => {
      return { reason: "invalid-input", field };
    });
  const candidates: Array<TextIssue | undefined> = [
    ...invalidDimensionIssues,
    style.profile !== "generic" || !_isValidInstance(style.font)
      ? { reason: "unsupported-instance" }
      : undefined,
    Object.values(style.features ?? {}).some(Boolean) ||
    ![undefined, "normal", "tabular"].includes(style.figures) ||
    ![undefined, "none", "uppercase", "lowercase", "capitalize"].includes(
      style.textTransform,
    )
      ? { reason: "unsupported-feature" }
      : undefined,
    style.figures === "tabular" && !style.font.features.tabular
      ? { reason: "unsupported-feature", field: "figures" }
      : undefined,
  ];
  return candidates.filter(isDefined).map((issue) => {
    return {
      ...issue,
      fontId: style.font.fontId,
      instanceId: style.font.instanceId,
    };
  });
}
