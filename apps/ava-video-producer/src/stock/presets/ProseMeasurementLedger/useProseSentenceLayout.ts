import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getSanitizedSentenceFromInput,
  getSentenceGlyphsFromInput,
  getSentenceGlyphsFromMeasuredLayout,
} from "./getSentenceGlyphsFromInput";
import {
  SENTENCE_FONT_SIZE,
  SENTENCE_LINE_GAP,
  SENTENCE_MAX_LINES,
  SENTENCE_WIDTH,
  SENTENCE_X,
  SENTENCE_Y,
} from "./sentenceLayout";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { SentenceGlyph } from "./getSentenceGlyphsFromInput";
import type { Input } from "./ProseMeasurementLedger.schema";

type ProseSentenceLayout = {
  measured: StockTextLayout;
  glyphs: SentenceGlyph[];
};

/** Resolves one sentence layout for painting its spans and launching copies. */
export function useProseSentenceLayout(
  input: Readonly<Input>,
): ProseSentenceLayout | undefined {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.secondary;
  const sanitized = getSanitizedSentenceFromInput(input);
  const measured = measureSlotForPaint({
    collector,
    slot: {
      item: "prose-measurement-ledger",
      slotId: "sentence",
      fieldPath: ["fragments"],
      tokenPath: "text.graphic.secondary",
      text: sanitized.displayText,
      role,
      fontSize: SENTENCE_FONT_SIZE,
      x: SENTENCE_X,
      y: SENTENCE_Y,
      width: SENTENCE_WIDTH,
      maxLines: SENTENCE_MAX_LINES,
      preserveTokens: { lineGap: SENTENCE_LINE_GAP },
    },
  });
  if (!measured) {
    return undefined;
  }
  const glyphs =
    measured.profile === "generic"
      ? getSentenceGlyphsFromMeasuredLayout({
          layout: measured.layout,
          sanitized,
        })
      : getSentenceGlyphsFromInput(input);
  return { measured, glyphs };
}
