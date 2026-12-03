import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { FIGURE_SIZE } from "../../graphics-charts/MetricCounter/MetricCounter.constants";
import { getPillTextSlot } from "../../graphics-common/getSharedGraphicTextSlots";
import { getChartCounterRange } from "../legacy/getChartCounterRange";
import {
  getChartHeaderSlots,
  getChartTextSlot,
} from "../legacy/getChartTextSlot";
import {
  buildChartCounterText,
  getCounterEnvelopeTexts,
} from "../legacy/getCounterEnvelopeTexts";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { MetricCounterInput } from "./MetricCounter.schema";

/** Uses the same integer formatting as every painted animation state. */
export function buildMetricCounterText(value: number, unit: string): string {
  return buildChartCounterText(value, unit, true);
}
/** Actual figure typography and fixed panel-relative display clearance. */
export function getMetricCounterValueSlot({
  input,
  theme,
  value = input.value,
}: Readonly<{
  input: MetricCounterInput;
  theme: ResolvedVideoTheme;
  value?: number;
}>): SingleLineTextSlot {
  const slot = getChartTextSlot({
    item: "metric-counter",
    theme,
    slotId: "value",
    fieldPath: ["value"],
    text: buildMetricCounterText(value, input.unit),
    roleName: "figure",
    size: FIGURE_SIZE,
    x: 165,
    y: 301,
    width: 624,
    availableBounds: { x: 165, y: 200, width: 624, height: 126 },
    classicReference: { fontId: "arial", fontSize: 103 },
    classicValidation: {
      policy: "target",
      text: buildMetricCounterText(input.value, input.unit),
    },
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-pill"
      : undefined,
  });
  return {
    ...slot,
    envelopeTexts: getCounterEnvelopeTexts({
      ...getChartCounterRange({ theme, to: input.value }),
      unit: input.unit,
      grouped: true,
      slot,
    }),
  };
}
/** Complete figure, label, header and caption inventory before animation. */
export function getMetricCounterTextSlots({
  input,
  theme,
}: StockTextSlotContext<MetricCounterInput>): readonly SingleLineTextSlot[] {
  return [
    ...getChartHeaderSlots("metric-counter", theme),
    _getLabelSlot({ input, theme }),
    getMetricCounterValueSlot({ input, theme }),
    getPillTextSlot({
      theme,
      x: 170,
      y: 326,
      width: 173,
      text: getStockDisplayCopyFromDescriptor({
        descriptor: LEGACY_DISPLAY_COPY["metric-counter"].sampleTotal,
      }),
      identity: {
        item: "metric-counter",
        slotId: "displayCopy.sampleTotal",
        fieldPath: ["displayCopy", "sampleTotal"],
        tokenPath: "text.graphic.pill",
      },
    }),
    _getCaptionSlot({ input, theme }),
  ];
}

function _getLabelSlot({
  input,
  theme,
}: Pick<
  StockTextSlotContext<MetricCounterInput>,
  "input" | "theme"
>): SingleLineTextSlot {
  return getChartTextSlot({
    item: "metric-counter",
    theme,
    slotId: "label",
    fieldPath: ["label"],
    text: input.label,
    roleName: "body",
    x: 170,
    y: 185,
    width: 620,
    availableBounds: {
      x: 170,
      y:
        135 +
        (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
      width: 620,
      height:
        65 -
        (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
    },
    classicReference: { fontId: "arial", fontSize: 20 },
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-pill"
      : undefined,
  });
}

function _getCaptionSlot({
  input,
  theme,
}: Pick<
  StockTextSlotContext<MetricCounterInput>,
  "input" | "theme"
>): SingleLineTextSlot {
  return getChartTextSlot({
    item: "metric-counter",
    theme,
    slotId: "displayCopy.aMeasuredArrivalFollowedByAReadingHold",
    fieldPath: ["displayCopy", "aMeasuredArrivalFollowedByAReadingHold"],
    text: getStockDisplayCopyFromDescriptor({
      descriptor:
        LEGACY_DISPLAY_COPY["metric-counter"]
          .aMeasuredArrivalFollowedByAReadingHold,
    }),
    roleName: "secondary",
    x: 480,
    y: 550,
    anchor: "middle",
    width: 832,
    availableBounds: { x: 64, y: 491, width: 832, height: 109 },
    classicValidation: { policy: "unbounded" },
  });
}
