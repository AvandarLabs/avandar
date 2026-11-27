import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import {
  HEADING_SIZE,
  SAMPLE_NOTE_SIZE,
} from "../../graphics-charts/LineTrace/LineTrace.constants";
import {
  getChartHeaderSlots,
  getChartTextSlot,
} from "../legacy/getChartTextSlot";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { LineTraceInput } from "./LineTrace.schema";

/** Complete chart labels, independent of the trace reveal. */
export function getLineTraceTextSlots({
  input,
  theme,
}: StockTextSlotContext<LineTraceInput>): readonly SingleLineTextSlot[] {
  return [
    ..._getHeadingAndGridSlots({ input, theme }),
    ..._getPeriodsSlots({ input, theme }),
    ..._getLegendSlots({ input, theme }),
    ..._getSampleNoteSlots({ input, theme }),
  ];
}

function _getHeadingAndGridSlots({
  input,
  theme,
}: Pick<
  StockTextSlotContext<LineTraceInput>,
  "input" | "theme"
>): readonly SingleLineTextSlot[] {
  const slot = (
    options: Omit<Parameters<typeof getChartTextSlot>[0], "theme" | "item">,
  ) => {
    return getChartTextSlot({ ...options, theme, item: "line-trace" });
  };
  return [
    ...getChartHeaderSlots("line-trace", theme),
    slot({
      slotId: "heading",
      fieldPath: ["heading"],
      text: input.heading,
      roleName: "title",
      size: HEADING_SIZE,
      x: 64,
      y: 111,
      width: 832,
      availableBounds: {
        x: 64,
        y: 44 + theme.components.Pill.height,
        width: 832,
        height: 143 - 44 - theme.components.Pill.height,
      },
      classicReference: { fontId: "arial", fontSize: 29 },
    }),
    ..._getGridSlots({ input, theme }),
  ];
}

function _getPeriodsSlots({
  input,
  theme,
}: Pick<
  StockTextSlotContext<LineTraceInput>,
  "input" | "theme"
>): readonly SingleLineTextSlot[] {
  const slot = (
    options: Omit<Parameters<typeof getChartTextSlot>[0], "theme" | "item">,
  ) => {
    return getChartTextSlot({ ...options, theme, item: "line-trace" });
  };
  return [
    slot({
      slotId: "period.first",
      fieldPath: ["points"],
      text: "01",
      roleName: "footnote",
      x: 121,
      y: 491,
      width: 100,
      availableBounds: { x: 121, y: 463, width: 100, height: 60 },
      classicValidation: { policy: "unbounded" },
    }),
    slot({
      slotId: "period.last",
      fieldPath: ["points"],
      text: String(input.points.length).padStart(2, "0"),
      roleName: "footnote",
      x: 839,
      y: 491,
      anchor: "end",
      width: 100,
      availableBounds: { x: 739, y: 463, width: 100, height: 60 },
      classicValidation: { policy: "unbounded" },
    }),
  ];
}

function _getLegendSlots({
  input,
  theme,
}: Pick<
  StockTextSlotContext<LineTraceInput>,
  "input" | "theme"
>): readonly SingleLineTextSlot[] {
  const slot = (
    options: Omit<Parameters<typeof getChartTextSlot>[0], "theme" | "item">,
  ) => {
    return getChartTextSlot({ ...options, theme, item: "line-trace" });
  };
  return [
    slot({
      slotId: "seriesLabel",
      fieldPath: ["seriesLabel"],
      text: input.seriesLabel,
      roleName: "note",
      x: 137,
      y: 548,
      width: 105,
      availableBounds: { x: 137, y: 523, width: 119, height: 50 },
      classicReference: { fontId: "arial", fontSize: 15 },
    }),
    ...(input.showReference
      ? [
          slot({
            slotId: "referenceLabel",
            fieldPath: ["referenceLabel"],
            text: input.referenceLabel,
            roleName: "note",
            x: 276,
            y: 548,
            width: 170,
            availableBounds: { x: 276, y: 523, width: 170, height: 50 },
            classicReference: { fontId: "arial", fontSize: 15 },
          }),
        ]
      : []),
  ];
}

function _getSampleNoteSlots({
  input,
  theme,
}: Pick<
  StockTextSlotContext<LineTraceInput>,
  "input" | "theme"
>): readonly SingleLineTextSlot[] {
  const slot = (
    options: Omit<Parameters<typeof getChartTextSlot>[0], "theme" | "item">,
  ) => {
    return getChartTextSlot({ ...options, theme, item: "line-trace" });
  };
  return [
    slot({
      slotId: "displayCopy.samplePeriods",
      fieldPath: ["displayCopy", "samplePeriods"],
      text: getStockDisplayCopyFromDescriptor({
        descriptor: LEGACY_DISPLAY_COPY["line-trace"].samplePeriods,
      }),
      roleName: "note",
      size: SAMPLE_NOTE_SIZE,
      x: 896,
      y: 548,
      anchor: "end",
      width: 450,
      availableBounds: { x: 446, y: 523, width: 450, height: 50 },
      classicValidation: { policy: "unbounded" },
    }),
  ];
}

function _getGridSlots({
  theme,
}: Pick<
  StockTextSlotContext<LineTraceInput>,
  "input" | "theme"
>): readonly SingleLineTextSlot[] {
  const slot = (
    options: Omit<Parameters<typeof getChartTextSlot>[0], "theme" | "item">,
  ) => {
    return getChartTextSlot({ ...options, theme, item: "line-trace" });
  };
  return [
    ...[0, 25, 50, 75, 100].map((value) => {
      return slot({
        slotId: `ticks.${value}`,
        fieldPath: ["ticks", value],
        text: String(value),
        roleName: "pill",
        x: 99,
        y: 463 - value * 3.1,
        anchor: "end",
        width: 99,
        availableBounds: {
          x: 0,
          y: 463 - value * 3.1 - 30,
          width: 110,
          height: 60,
        },
        classicValidation: { policy: "unbounded" },
      });
    }),
  ];
}
