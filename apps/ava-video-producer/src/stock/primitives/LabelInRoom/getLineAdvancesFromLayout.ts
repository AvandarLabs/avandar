import { ClassicTextMetrics } from "../../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** One painted line without the theme's letter spacing. */
export type LineAdvance = {
  width: number;
  /** How many letters the theme's letter spacing comes after. */
  numLetters: number;
};

/** What a browser spaces as one letter, for example an "e" with its accent. */
const LETTERS: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});

/**
 * Each line of a Classic layout, as wide as its letters are next to each
 * other. The width such a layout reports is the one its lines are broken at.
 * Around Arial that has much to spare, so its lines are measured closer here.
 */
export function getLineAdvancesFromLayout({
  lines,
  slot: { role, fontSize },
}: Readonly<StockTextLayout & { profile: "classic" }>): LineAdvance[] {
  const getWidth =
    role.fontId === "arial"
      ? ClassicTextMetrics.width
      : ClassicTextMetrics.stockWidth;
  return lines.map((text) => {
    return {
      width: getWidth({ text, fontSize }),
      numLetters: Array.from(LETTERS.segment(text)).length,
    };
  });
}
