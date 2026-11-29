import type { TextFontSource, TextStyle } from "./textMetrics.types";

/** Record identity used by measured runs and exact source-face render spans. */
export function getSourceFromStyle(
  style: Readonly<TextStyle>,
): TextFontSource {
  return {
    fontId: style.font.fontId,
    instanceId: style.font.instanceId,
    weight: style.font.weight,
    assetSha256: style.font.assetSha256,
    metricsSha256: style.metricsSha256,
    algorithmVersion: style.font.algorithmVersion,
  };
}
