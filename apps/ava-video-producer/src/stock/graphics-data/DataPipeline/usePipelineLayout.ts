import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getLetterSpacingFromTypeStyle } from "../../graphics-common/getLetterSpacingFromTypeStyle";
import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { getConservativeWidthFromText } from "../../text/getConservativeWidthFromText";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FOOTER_Y, STAGE_SPACING } from "./DataPipeline.constants";
import { STAGE_WIDTH } from "./PipelineStage/PipelineStage.constants";

/** Stages of a full pipeline, which starts at the theme's margin. */
const FULL_COUNT = 4;
/** Bare canvas between the words under the rail. */
const WORD_GAP = 12;

/** The left and right edge of something in canvas units. */
type Span = Readonly<{ left: number; right: number }>;

/** Where `DataPipeline` puts its cards, its rail and the words under it. */
export type PipelineLayout = Readonly<{
  /** Left edge of each stage card. */
  stageXs: readonly number[];
  rail: Span;
  /** The outer edges of INPUT and OUTPUT. */
  words: Span;
}>;

function useWordsWidth(): number {
  const { meta } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const { input, output } = LEGACY_DISPLAY_COPY["data-pipeline"];
  const { fontSize } = meta;
  const spacing = Math.max(
    0,
    getLetterSpacingFromTypeStyle({ style: meta, fontSize }) ?? 0,
  );
  return [input, output].reduce((total, descriptor) => {
    const text = getStockDisplayCopyFromDescriptor({ descriptor });
    const measured = getTextFitInsideOwnBounds(
      getSingleLineSlotFromHint({
        item: "data-pipeline",
        role: meta,
        tokenPath: "text.graphic.meta",
        text,
        fontSize,
        x: GRAPHIC_WIDTH / 2,
        y: FOOTER_Y,
        anchor: "middle",
      }),
    );
    // `Text` reports a word that cannot be measured where it is painted.
    if (!measured.ok) {
      return total;
    }
    // The layout of a font without bundled glyphs leaves out letter spacing.
    // The wider of both faces also holds the word in a fallback font.
    const advances = [true, false].map((mono) => {
      return getConservativeWidthFromText({ text, fontSize, mono });
    });
    const tracked = Math.max(...advances) + spacing * text.length;
    return total + Math.max(measured.value.width, tracked);
  }, WORD_GAP);
}

/**
 * Lays out the cards of `DataPipeline`. A full pipeline keeps its four fixed
 * places, which films fly a card out of. A shorter one is centered with its
 * rail and words. The words only stand wider than the rail when they are set
 * too large to stand side by side under it.
 */
export function usePipelineLayout(count: number): PipelineLayout {
  const { margin } = GraphicThemeHooks.useGraphicTokens().layout.graphic;
  const wordsWidth = useWordsWidth();
  const railWidth = (count - 1) * STAGE_SPACING + STAGE_WIDTH;
  const centeredLeft = (GRAPHIC_WIDTH - railWidth) / 2;
  const isAtMargin =
    count === FULL_COUNT && margin + railWidth <= GRAPHIC_WIDTH;
  const left = isAtMargin ? margin : centeredLeft;
  const rail = { left, right: left + railWidth };
  const overhang = Math.max(0, wordsWidth - railWidth) / 2;
  return {
    rail,
    words: { left: rail.left - overhang, right: rail.right + overhang },
    stageXs: Array.from({ length: count }, (_, index) => {
      return left + index * STAGE_SPACING;
    }),
  };
}
