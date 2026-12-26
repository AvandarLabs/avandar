import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SentenceGlyphText } from "./SentenceGlyphText";
import type { SentenceGlyph } from "../getSentenceGlyphsFromInput";
import type { ReactNode } from "react";

/** The Classic sentence, one element for each character. */
export function ClassicSentenceSpans({
  glyphs,
}: Readonly<{ glyphs: readonly SentenceGlyph[] }>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return glyphs.map((glyph) => {
    return <SentenceGlyphText key={glyph.start} {...{ glyph, tokens }} />;
  });
}
