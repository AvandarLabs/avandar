import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import {
  BAR_LABEL_SIZE,
  HEADING_SIZE,
} from "../../graphics-charts/BarRace/BarRace.constants";
import { getChartCounterRange } from "../legacy/getChartCounterRange";
import {
  getChartHeaderSlots,
  getChartTextSlot,
} from "../legacy/getChartTextSlot";
import {
  getCounterEnvelopeTexts,
  buildChartCounterText,
} from "../legacy/getCounterEnvelopeTexts";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { BarRaceInput } from "./BarRace.schema";

/**
 * Intrinsic row labels remain independent of the animated rank and bar
 * width.
 */
export function getBarRaceRowSlots({
  bar,
  index,
  theme,
  value = bar.end,
}: Readonly<{
  bar: BarRaceInput["bars"][number];
  index: number;
  theme: ResolvedVideoTheme;
  value?: number;
}>): readonly SingleLineTextSlot[] {
  const number = getChartTextSlot({
    item: "bar-race",
    theme,
    slotId: `bars.${index}.value`,
    fieldPath: ["bars", index],
    text: buildChartCounterText(Math.round(value)),
    roleName: "code",
    x: 0,
    y: 29,
    width: 960 - 220 - 600,
    availableBounds: { x: 0, y: 0, width: 140, height: 43 },
    classicValidation: { policy: "unbounded" },
  });
  return [
    _getRowLabelSlot({ bar, index, theme }),
    {
      ...number,
      envelopeTexts: getCounterEnvelopeTexts({
        ...getChartCounterRange({
          theme,
          from: bar.start,
          to: bar.end,
          isBar: true,
        }),
        slot: number,
      }),
    },
  ];
}
/** Every painted label and both conditional period captions. */
export function getBarRaceTextSlots({
  input,
  theme,
}: StockTextSlotContext<BarRaceInput>): readonly SingleLineTextSlot[] {
  return [
    ..._getHeadingSlots({ input, theme }),
    ..._getGridSlots({ input, theme }),
    ..._getRowsSlots({ input, theme }),
    ..._getFooterSlots({ input, theme }),
  ];
}

function _getHeadingSlots({
  input,
  theme,
}: Pick<
  StockTextSlotContext<BarRaceInput>,
  "input" | "theme"
>): readonly SingleLineTextSlot[] {
  const slot = (
    options: Omit<Parameters<typeof getChartTextSlot>[0], "theme" | "item">,
  ) => {
    return getChartTextSlot({ ...options, theme, item: "bar-race" });
  };
  return [
    ...getChartHeaderSlots("bar-race", theme),
    slot({
      slotId: "heading",
      fieldPath: ["heading"],
      text: input.heading,
      roleName: "title",
      size: HEADING_SIZE,
      x: 64,
      y: 112,
      width: 832,
      availableBounds: {
        x: 64,
        y: 44 + theme.components.Pill.height,
        width: 832,
        height: 157 - 44 - theme.components.Pill.height,
      },
      classicReference: { fontId: "arial", fontSize: 29 },
    }),
  ];
}

function _getGridSlots({
  input,
  theme,
}: Pick<
  StockTextSlotContext<BarRaceInput>,
  "input" | "theme"
>): readonly SingleLineTextSlot[] {
  const slot = (
    options: Omit<Parameters<typeof getChartTextSlot>[0], "theme" | "item">,
  ) => {
    return getChartTextSlot({ ...options, theme, item: "bar-race" });
  };
  return [
    ...[0, 25, 50, 75, 100].map((value) => {
      return slot({
        slotId: `ticks.${value}`,
        fieldPath: ["ticks", value],
        text: String(value),
        roleName: "footnote",
        x: 205 + value * 6,
        y: 507,
        anchor: "middle",
        width: 150,
        availableBounds: { x: 130 + value * 6, y: 474, width: 150, height: 50 },
        classicValidation: { policy: "unbounded" },
      });
    }),
  ];
}

function _getRowsSlots({
  input,
  theme,
}: Pick<
  StockTextSlotContext<BarRaceInput>,
  "input" | "theme"
>): readonly SingleLineTextSlot[] {
  const slot = (
    options: Omit<Parameters<typeof getChartTextSlot>[0], "theme" | "item">,
  ) => {
    return getChartTextSlot({ ...options, theme, item: "bar-race" });
  };
  return [
    ...input.bars.flatMap((bar, index) => {
      return getBarRaceRowSlots({ bar, index, theme });
    }),
    ...(input.showLegend
      ? input.bars.map((bar, index) => {
          return slot({
            slotId: `bars.${index}.legend`,
            fieldPath: ["bars", index, "label"],
            text: bar.label,
            roleName: "choice",
            x: 86 + index * 216,
            y: 552,
            width: 197,
            availableBounds: {
              x: 86 + index * 216,
              y: 524,
              width: 197,
              height: 42,
            },
            classicValidation: { policy: "unbounded" },
          });
        })
      : []),
  ];
}

function _getFooterSlots({
  input,
  theme,
}: Pick<
  StockTextSlotContext<BarRaceInput>,
  "input" | "theme"
>): readonly SingleLineTextSlot[] {
  const slot = (
    options: Omit<Parameters<typeof getChartTextSlot>[0], "theme" | "item">,
  ) => {
    return getChartTextSlot({ ...options, theme, item: "bar-race" });
  };
  return [
    slot({
      slotId: "displayCopy.illustrativeValuesFixed0100Scale",
      fieldPath: ["displayCopy", "illustrativeValuesFixed0100Scale"],
      text: getStockDisplayCopyFromDescriptor({
        descriptor:
          LEGACY_DISPLAY_COPY["bar-race"].illustrativeValuesFixed0100Scale,
      }),
      roleName: "data",
      x: 64,
      y: 580,
      width: 500,
      availableBounds: { x: 64, y: 566, width: 500, height: 34 },
      classicValidation: { policy: "unbounded" },
    }),
    ...(["periodTransition", "periodFinal"] as const).map((name) => {
      return slot({
        slotId: `displayCopy.${name}`,
        fieldPath: ["displayCopy", name],
        text: getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["bar-race"][name],
        }),
        roleName: "detail",
        x: 896,
        y: 580,
        anchor: "end",
        width: 332,
        availableBounds: { x: 564, y: 566, width: 332, height: 34 },
        classicValidation: { policy: "unbounded" },
      });
    }),
  ];
}

function _getRowLabelSlot({
  bar,
  index,
  theme,
}: Readonly<{
  bar: BarRaceInput["bars"][number];
  index: number;
  theme: ResolvedVideoTheme;
}>): SingleLineTextSlot {
  return getChartTextSlot({
    item: "bar-race",
    theme,
    slotId: `bars.${index}.label`,
    fieldPath: ["bars", index, "label"],
    text: bar.label,
    roleName: "body",
    size: BAR_LABEL_SIZE,
    x: 177,
    y: 29,
    anchor: "end",
    width: 113,
    availableBounds: { x: 64, y: 0, width: 113, height: 43 },
    classicReference: { fontId: "arial", fontSize: 23 },
  });
}
