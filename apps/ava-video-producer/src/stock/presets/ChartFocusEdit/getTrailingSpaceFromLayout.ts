import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/**
 * The space that is part of every line after its last letter. A browser adds
 * the theme's letter spacing there too, but measured lines end at the letter.
 * Read by `CategoryName` to end the letters themselves at the bar.
 */
export function getTrailingSpaceFromLayout({
  profile,
  slot,
}: Readonly<StockTextLayout>): number {
  return profile === "classic"
    ? (slot.role.letterSpacing ?? 0) * slot.fontSize
    : 0;
}
