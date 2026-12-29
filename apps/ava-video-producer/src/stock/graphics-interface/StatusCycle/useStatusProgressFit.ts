import { getCachedTextCalculation } from "../../../textMetrics/getCachedTextCalculation";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import {
  getSingleLineSlotFromHint,
  withContainer,
} from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STATUS_PROGRESS_MAX } from "./StatusCycle.constants";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../../textFit/textFit.types";

const ENVELOPE_LIMIT = 64;

type Collector = ReturnType<typeof useTextFitCollector>;
type Slot = Extract<TextSlot, { policy: "single-line" }>;
type CounterOptions = {
  collector: Collector;
  slot: Slot;
  container?: TextFitHint["container"];
};

function checkCounterChunks({
  collector,
  slot,
  container,
}: Readonly<CounterOptions>): boolean {
  const numValues = STATUS_PROGRESS_MAX + 1;
  return Array.from(
    { length: Math.ceil(numValues / ENVELOPE_LIMIT) },
    (_chunk, chunkIndex) => {
      const offset = chunkIndex * ENVELOPE_LIMIT;
      return Array.from(
        { length: Math.min(ENVELOPE_LIMIT, numValues - offset) },
        (_, valueIndex) => {
          return `${offset + valueIndex}%`;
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
  text: string | undefined,
  panelFit: Pick<TextFitHint, "container" | "unsupportedGeometry">,
): TextFitHint | undefined {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.footnote;
  const collector = useTextFitCollector();
  if (text === undefined) {
    return undefined;
  }
  const hint = { ...panelFit, slotId: "progress", fieldPath: ["states"] };
  if (VIDEO_FONT_REGISTRY[role.fontId].source !== "curated") {
    return hint;
  }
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
      container,
    });
  return fits ? { ...hint, skip: true } : undefined;
}
