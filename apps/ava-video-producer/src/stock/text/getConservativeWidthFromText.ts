import { ClassicTextMetrics } from "../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";

/**
 * Bounds Arial regular/600-weight or Courier advances without loading fonts.
 */
export function getConservativeWidthFromText({
  text,
  fontSize,
  mono = false,
}: Readonly<{ text: string; fontSize: number; mono?: boolean }>): number {
  return ClassicTextMetrics.width({ text, fontSize, mono });
}
