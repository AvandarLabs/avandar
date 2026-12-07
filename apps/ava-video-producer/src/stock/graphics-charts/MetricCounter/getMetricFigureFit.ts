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
        text: `${input.value.toLocaleString("en-US")}${input.unit}`,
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
      ...getChartCounterRange({ theme, to: input.value }),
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
    classicReference: { fontId: "arial", fontSize: 103 },
    container: {
      left: METRIC_PANEL.x,
      top: METRIC_PANEL.y,
      width: METRIC_PANEL.width,
      height: METRIC_PANEL.height,
      radius: theme.components.Panel.radius * theme.semantic.corner.scale,
      stroke: inset,
    },
    bounds: {
      x: METRIC_PANEL.x + inset,
      y: METRIC_PANEL.y + inset,
      width: METRIC_PANEL.width - 2 * inset,
      height: METRIC_PANEL.height - 2 * inset,
    },
  };
}
