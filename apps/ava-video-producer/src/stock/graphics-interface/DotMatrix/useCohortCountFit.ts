import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { getChartCounterRange } from "../../presets/legacy/getChartCounterRange";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { COUNT_SIZE } from "./DotMatrix.constants";
import type { TextFitHint } from "../../textFit/textFit.types";

const ENVELOPE_LIMIT = 64;

function _getCountEnvelopes(
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>,
  total: number,
): string[][] {
  const { minimum, maximum } = getChartCounterRange({ theme, to: total });
  const count = maximum - minimum + 1;
  return Array.from(
    { length: Math.ceil(count / ENVELOPE_LIMIT) },
    (_group, groupIndex) => {
      const offset = groupIndex * ENVELOPE_LIMIT;
      return Array.from(
        { length: Math.min(ENVELOPE_LIMIT, count - offset) },
        (_witness, index) => {
          return String(minimum + offset + index);
        },
      );
    },
  );
}

/** Measures every rounded count of the themed reveal for CohortCount. */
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
  const fits = _getCountEnvelopes(theme, total).every((envelopeTexts) => {
    const slot = getSingleLineSlotFromHint({
      ...style,
      item: "dot-matrix",
      tokenPath: "text.graphic.figure",
      text: String(selected),
      x: 744,
      y: 288,
      hint: { ...hint, envelopeTexts },
    });
    return measureSlotForPaint({ collector, slot }) !== undefined;
  });
  return fits ? { ...hint, skip: true } : undefined;
}
