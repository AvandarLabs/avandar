import { getCachedTextCalculation } from "../../../textMetrics/getCachedTextCalculation";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { getChartMotionProgressBounds } from "../../presets/legacy/getChartCounterRange";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import {
  getSingleLineSlotFromHint,
  withContainer,
} from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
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
  container?: TextFitHint["container"];
};

function checkCounterChunks({
  collector,
  slot,
  minimum,
  maximum,
  container,
}: Readonly<CounterOptions>): boolean {
  const count = maximum - minimum + 1;
  return Array.from(
    { length: Math.ceil(count / ENVELOPE_LIMIT) },
    (_chunk, chunkIndex) => {
      const offset = chunkIndex * ENVELOPE_LIMIT;
      return Array.from(
        { length: Math.min(ENVELOPE_LIMIT, count - offset) },
        (_, valueIndex) => {
          return `${minimum + offset + valueIndex}%`;
        },
      );
    },
  ).every((envelopeTexts) => {
    const chunk = { ...slot, text: envelopeTexts[0]!, envelopeTexts };
    return (
      measureSlotForPaint({
        collector,
        slot: container ? withContainer({ slot: chunk, container }) : chunk,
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
    namespace: "status-cycle-progress",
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
  const range = getChartMotionProgressBounds(theme, "travel");
  const minimum = Math.round(range.minimum * 100);
  const maximum = Math.round(range.maximum * 100);
  const { container, ...identity } = hint;
  const slot = getSingleLineSlotFromHint({
    item: "status-cycle",
    tokenPath: "text.graphic.footnote",
    role,
    fontSize: role.fontSize,
    text,
    x: 748,
    y: 408,
    anchor: "end",
    hint: identity,
  });
  const current = container ? withContainer({ slot, container }) : slot;
  const fits =
    measureSlotForPaint({ collector, slot: current }) !== undefined &&
    checkCounter({
      collector,
      slot: { ...slot, text: "" },
      minimum,
      maximum,
      container,
    });
  return fits ? { ...hint, skip: true } : undefined;
}
