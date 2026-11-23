import { ClassicTextMetrics } from "../../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";

/** Fixed supported font sizes keep typography stable at every frame. */
export type FitTextSize = 12 | 14 | 16 | 18 | 20 | 24 | 28 | 32;

type TextBounds = {
  text: string;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  /** Split only a token wider than the slot. Ordinary words stay intact. */
  breakLongWords?: boolean;
  /** Treat plain-label hard breaks and tabs as layout spaces only. */
  normalizeWhitespace?: boolean;
};

/**
 * Wraps complete words using conservative, deterministic Arial width estimates.
 */
export function wrapTextToLines({
  text,
  width,
  fontSize,
  maxLines,
  breakLongWords = false,
  normalizeWhitespace = false,
}: Readonly<TextBounds>): string[] {
  return ClassicTextMetrics.wrapStockText({
    text,
    width,
    fontSize,
    maxLines,
    breakLongWords,
    normalizeWhitespace,
  });
}
export type { TextBounds };
