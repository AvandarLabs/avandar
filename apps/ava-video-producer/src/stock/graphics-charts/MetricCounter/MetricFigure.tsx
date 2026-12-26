import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Pill } from "../../graphics-common/Pill";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMetricFigureFit } from "./getMetricFigureFit";
import { PILL_AT, FIGURE_SIZE } from "./MetricCounter.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { MetricFigureData } from "./MetricCounter.types";
import type { ReactNode } from "react";

type Props = MetricFigureData;

function _getTitleFit({
  bounds,
  container,
}: Readonly<TextFitHint>): TextFitHint {
  return {
    slotId: "label",
    fieldPath: ["label"],
    width: 620,
    bounds,
    container,
    classicReference: { fontId: "arial", fontSize: 20 },
  };
}

/** Renders the metric figure layer for MetricCounter. */
export function MetricFigure(options: Readonly<Props>): ReactNode {
  const { input, value } = options;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const text = `${value.toLocaleString("en-US")}${input.unit}`;
  const figure = { x: 165, y: 301, size: FIGURE_SIZE };
  const fit = getMetricFigureFit({ ...figure, input, theme, text });
  return (
    <>
      <Text
        x={170}
        y={185}
        fill={options.color.textMuted}
        fit={_getTitleFit(fit)}
      >
        {options.input.label}
      </Text>
      <Text role="figure" {...figure} fit={fit}>
        {text}
      </Text>
      <g
        opacity={options.motion.ramp(
          options.frame,
          PILL_AT,
          options.motion.sheet,
        )}
      >
        <Pill
          x={170}
          y={326}
          width={173}
          text={getStockDisplayCopyFromDescriptor({
            descriptor: LEGACY_DISPLAY_COPY["metric-counter"].sampleTotal,
          })}
          color={options.accent}
        />
      </g>
    </>
  );
}
