import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { getChartCounterRange } from "../../presets/legacy/getChartCounterRange";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { RacingBarData } from "./BarRace.types";

type Options = Pick<RacingBarData, "bar" | "i"> & {
  x: number;
  y: number;
  value: number;
};

const MAX_ENVELOPE_TEXTS = 64;

/** Checks every rounded display value from the two themed ramps. */
export function useRacingBarValueFit({
  bar,
  i,
  x,
  y,
  value,
}: Readonly<Options>): TextFitHint | undefined {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const role = theme.semantic.text.graphic.code;
  const hint = {
    slotId: `bars.${i}.value`,
    fieldPath: ["bars", i],
    width: 140,
    bounds: STOCK_TEXT_CANVAS,
  };
  const slot = getSingleLineSlotFromHint({
    item: "bar-race",
    tokenPath: "text.graphic.code",
    role,
    fontSize: role.fontSize,
    text: String(Math.round(value)),
    x,
    y,
    hint,
  });
  const ranges =
    VIDEO_FONT_REGISTRY[role.fontId].source === "curated"
      ? _getValueEnvelopes(
          getChartCounterRange({
            theme,
            from: bar.start,
            to: bar.end,
            isBar: true,
          }),
        )
      : [undefined];
  const fits = ranges.every((envelopeTexts) => {
    return measureSlotForPaint({ collector, slot: { ...slot, envelopeTexts } });
  });
  return fits ? { skip: true, slotId: hint.slotId } : undefined;
}

/** Keeps each group within the shared limit on animation witnesses. */
function _getValueEnvelopes({
  minimum,
  maximum,
}: ReturnType<typeof getChartCounterRange>) {
  const count = maximum - minimum + 1;
  return Array.from(
    { length: Math.ceil(count / MAX_ENVELOPE_TEXTS) },
    (_group, groupIndex) => {
      const offset = groupIndex * MAX_ENVELOPE_TEXTS;
      return Array.from(
        { length: Math.min(count - offset, MAX_ENVELOPE_TEXTS) },
        (_value, valueIndex) => {
          return String(minimum + offset + valueIndex);
        },
      );
    },
  );
}
