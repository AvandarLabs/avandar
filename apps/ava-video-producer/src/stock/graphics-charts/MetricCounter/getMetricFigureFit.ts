import { ClassicTextMetrics } from "../../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { getChartCounterRange } from "../../presets/legacy/getChartCounterRange";
import { getCounterEnvelopeTexts } from "../../presets/legacy/getCounterEnvelopeTexts";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { METRIC_PANEL } from "./MetricCounter.constants";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { MetricCounterInput } from "../../presets/MetricCounter/MetricCounter.schema";
import type { TextFitHint } from "../../textFit/textFit.types";

type Options = {
  input: MetricCounterInput;
  theme: ResolvedVideoTheme;
  x: number;
  y: number;
  size: string;
  text: string;
};

/** Bounds the counter's formatted animation states inside its panel. */
export function getMetricFigureFit(options: Readonly<Options>): TextFitHint {
  const { input, theme, x, y, size, text } = options;
  const range = getChartCounterRange({ theme, to: input.value });
  const typography = theme.semantic.text.graphic;
  const style = getEffectiveStockTextStyle({
    role: typography.figure,
    codeRole: typography.code,
    fontSizes: theme.mantine.fontSizes,
    size,
  });
  const fit = _getFigureHint(theme);
  if (VIDEO_FONT_REGISTRY[style.role.fontId].source !== "curated") {
    return {
      ...fit,
      classicValidation: {
        policy: "target",
        text: _getWidestClassicText({ range, unit: input.unit, style }),
      },
    };
  }
  const slot = getSingleLineSlotFromHint({
    item: "metric-counter",
    tokenPath: "text.graphic.figure",
    ...style,
    x,
    y,
    text,
    hint: fit,
  });
  return {
    ...fit,
    envelopeTexts: getCounterEnvelopeTexts({
      ...range,
      unit: input.unit,
      grouped: true,
      slot,
    }),
  };
}

function _getFigureHint(theme: ResolvedVideoTheme): TextFitHint {
  const inset =
    (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2;
  return {
    slotId: "value",
    fieldPath: ["value"],
    width: 624,
    bounds: {
      x: METRIC_PANEL.x + inset,
      y: METRIC_PANEL.y + inset,
      width: METRIC_PANEL.width - 2 * inset,
      height: METRIC_PANEL.height - 2 * inset,
    },
  };
}

type ClassicWitnessOptions = {
  range: ReturnType<typeof getChartCounterRange>;
  unit: string;
  style: ReturnType<typeof getEffectiveStockTextStyle>;
};

/** Equal legacy digit widths make the longest signed and unsigned formats sufficient. */
function _getWidestClassicText({
  range,
  unit,
  style,
}: Readonly<ClassicWitnessOptions>): string {
  const witnesses = [
    range.maximum,
    range.minimum,
    ...(range.hasNegativeZero ? [-0] : []),
  ].map((value) => `${value.toLocaleString("en-US")}${unit}`);
  const width = (text: string) =>
    ClassicTextMetrics.width({
      text,
      fontSize: style.fontSize,
      mono: style.role.fontId === "courier",
    });
  return witnesses.reduce((widest, text) =>
    width(text) > width(widest) ? text : widest,
  );
}
