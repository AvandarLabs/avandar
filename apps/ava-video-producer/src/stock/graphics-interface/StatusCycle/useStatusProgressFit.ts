import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { getChartMotionProgressBounds } from "../../presets/legacy/getChartCounterRange";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";

const ENVELOPE_LIMIT = 64;

function _getProgressEnvelopes(
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>,
): string[][] {
  const range = getChartMotionProgressBounds(theme, "travel");
  const first = Math.round(range.minimum * 100);
  const count = Math.round(range.maximum * 100) - first + 1;
  return Array.from(
    { length: Math.ceil(count / ENVELOPE_LIMIT) },
    (_group, groupIndex) => {
      const offset = groupIndex * ENVELOPE_LIMIT;
      return Array.from(
        { length: Math.min(ENVELOPE_LIMIT, count - offset) },
        (_witness, index) => {
          return `${first + offset + index}%`;
        },
      );
    },
  );
}

/** Measures every possible rounded percentage for StatusTaskSummary. */
export function useStatusProgressFit(
  text: string,
  panelFit: Pick<TextFitHint, "container" | "unsupportedGeometry">,
): TextFitHint | undefined {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.footnote;
  const collector = useTextFitCollector();
  const hint = { ...panelFit, slotId: "progress", fieldPath: ["states"] };
  if (VIDEO_FONT_REGISTRY[role.fontId].source !== "curated") {
    return hint;
  }
  const fits = _getProgressEnvelopes(theme).every((envelopeTexts) => {
    const slot = getSingleLineSlotFromHint({
      item: "status-cycle",
      tokenPath: "text.graphic.footnote",
      role,
      fontSize: role.fontSize,
      text,
      x: 748,
      y: 408,
      anchor: "end",
      hint: { ...hint, envelopeTexts },
    });
    return measureSlotForPaint({ collector, slot }) !== undefined;
  });
  return fits ? { ...hint, skip: true } : undefined;
}
