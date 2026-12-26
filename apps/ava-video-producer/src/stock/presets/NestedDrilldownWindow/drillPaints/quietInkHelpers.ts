import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { getColorOver } from "../../../primitives/getColorOver/getColorOver";

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;
/** The shares of an ink that are tried, the faintest first. */
const NUM_SHARES = 20;

/** What an ink lies on: a fill that may let the ground through. */
type Card = { card: string; ground: string };

/** How far an ink stands out from the card it lies on, from 1 to 21. */
export function getInkContrast({
  color,
  card,
  ground,
}: Readonly<Card & { color: string }>): number {
  const behind = getColorOver({ color: card, behind: ground });
  return TextContrast.getContrastRatioFromColors({
    foreground: getColorOver({ color, behind }),
    background: behind,
  });
}

/**
 * The color of a word that steps back and can still be read, such as a group
 * that was not chosen. It is the theme's muted color as long as that one is
 * readable and stands out less than the usual ink. Otherwise it is the usual
 * ink, mixed with its card as far as it stays readable.
 */
export function getQuietInk({
  ink,
  muted,
  ...card
}: Readonly<Card & { ink: string; muted: string }>): string {
  const behind = getColorOver({ color: card.card, behind: card.ground });
  const getContrast = (color: string): number => {
    return getInkContrast({ color, ...card });
  };
  const mutedContrast = getContrast(muted);
  if (mutedContrast >= READABLE && mutedContrast < getContrast(ink)) {
    return muted;
  }
  const mixed = Array.from({ length: NUM_SHARES }, (_, index) => {
    const share = (index + 1) / NUM_SHARES;
    return getColorOver({ color: ink, opacity: share, behind });
  });
  return (
    mixed.find((color) => {
      return getContrast(color) >= READABLE;
    }) ?? ink
  );
}
