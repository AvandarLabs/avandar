import { getCachedTextCalculation } from "../../../textMetrics/getCachedTextCalculation";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { COUNT_SIZE } from "./DotMatrix.constants";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../../textFit/textFit.types";

const ENVELOPE_LIMIT = 64;

type Collector = ReturnType<typeof useTextFitCollector>;
type Slot = Extract<TextSlot, { policy: "single-line" }>;
type CounterOptions = {
  collector: Collector;
  slot: Slot;
  minimum: number;
  maximum: number;
};

function checkCounterChunks({
  collector,
  slot,
  minimum,
  maximum,
}: Readonly<CounterOptions>): boolean {
  const count = maximum - minimum + 1;
  return Array.from(
    { length: Math.ceil(count / ENVELOPE_LIMIT) },
    (_chunk, chunkIndex) => {
      const offset = chunkIndex * ENVELOPE_LIMIT;
      return Array.from(
        { length: Math.min(ENVELOPE_LIMIT, count - offset) },
        (_, valueIndex) => {
          return String(minimum + offset + valueIndex);
        },
      );
    },
  ).every((envelopeTexts) => {
    const chunk = { ...slot, text: envelopeTexts[0]!, envelopeTexts };
    return (
      measureSlotForPaint({
        collector,
        slot: chunk,
      }) !== undefined
    );
  });
}

function checkCounter({
  collector,
  ...options
}: Readonly<CounterOptions>): boolean {
  if (collector) {
    return checkCounterChunks({ collector, ...options });
  }
  const result = getCachedTextCalculation({
    namespace: "dot-matrix-selected-count",
    input: options,
    calculate: () => {
      return {
        ok: true,
        value: checkCounterChunks({ collector, ...options }),
      };
    },
  });
  return result.ok && result.value;
}

/**
 * Measures every number `CohortCount` shows on its way from 0 to the selected
 * total, on every frame, so a count that would not fit is known before it
 * starts.
 */
export function useCohortCountFit(
  selected: number,
  total: number,
): TextFitHint | undefined {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const { figure, code } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const collector = useTextFitCollector();
  const hint = { slotId: "selectedCount", fieldPath: ["groups"] };
  if (VIDEO_FONT_REGISTRY[figure.fontId].source !== "curated") {
    return hint;
  }
  const style = getEffectiveStockTextStyle({
    role: figure,
    codeRole: code,
    fontSizes: theme.mantine.fontSizes,
    size: COUNT_SIZE,
  });
  const slot = getSingleLineSlotFromHint({
    ...style,
    item: "dot-matrix",
    tokenPath: "text.graphic.figure",
    text: String(selected),
    x: 744,
    y: 288,
    hint,
  });
  const fits =
    measureSlotForPaint({ collector, slot }) !== undefined &&
    checkCounter({
      collector,
      slot: { ...slot, text: "" },
      minimum: 0,
      maximum: total,
    });
  return fits ? { ...hint, skip: true } : undefined;
}
