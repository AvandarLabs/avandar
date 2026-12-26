import { ARIAL_ADVANCES } from "./arialAdvances.constants";

/** Inputs for the frozen conservative Arial and Courier width policy. */
export type ClassicWidthOptions = {
  text: string;
  fontSize: number;
  mono?: boolean;
};

/**
 * Bounds Arial regular/600-weight or Courier advances without loading fonts.
 */
export function getClassicWidthFromText({
  text,
  fontSize,
  mono = false,
}: Readonly<ClassicWidthOptions>): number {
  if (!Number.isFinite(fontSize) || fontSize <= 0) {
    throw new Error("Text measurement requires a positive finite font size.");
  }
  return Array.from(text).reduce((total, character) => {
    const isCourierGlyph =
      (character.codePointAt(0) ?? 0) < 128 || character === "→";
    const advance = mono
      ? isCourierGlyph
        ? 0.601
        : 1.1
      : (ARIAL_ADVANCES[character] ?? 1.1);
    // Pixel rounding covers advances at the supported small font sizes.
    return total + Math.ceil(fontSize * advance);
  }, 0);
}
