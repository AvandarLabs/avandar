import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  REVENUE_SHARE_ITEM,
  createRevenueBounds,
  getRevenueTermOrigin,
  getRevenueTermShapeBoxes,
  getRevenueThemeMetrics,
} from "../RevenueShareTextGeometry";
import { getRevenueLegendAndTermSlots } from "./getRevenueLegendAndTermSlots";
import { getRevenuePeriodSlots } from "./getRevenuePeriodSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../TermLimitedRevenueShare.schema";

type SlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

const HEADER_IDS = [
  "arrangement.label",
  "money.unitLabel",
  "copy.receipts",
] as const;
const LEGEND_IDS = [
  "copy.operating",
  "copy.distribution",
  "copy.retained",
] as const;

function _buildAmountRelations(
  input: Readonly<Input>,
  periodIndex: number,
): StockTextNeighbors[] {
  if (!input.showAmounts) {
    return [];
  }
  const ids = [0, 1, 2].map((portion) => {
    return `periods.${periodIndex}.amounts.${portion}`;
  });
  const isStacked = input.arrangementLayout === "stacked";
  const below =
    isStacked && periodIndex === 0
      ? ["periods.1.label"]
      : !isStacked && periodIndex === 1
        ? ["arrangement.termBoundaryLabel"]
        : [];
  return ids.map((slotId, portion) => {
    return {
      slotId,
      left: ids.slice(0, portion),
      right: ids.slice(portion + 1),
      ...(below.length > 0 ? { below } : {}),
    };
  });
}

function _buildHeaderAndPeriodRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const isStacked = input.arrangementLayout === "stacked";
  const period0Amounts = input.showAmounts
    ? ["periods.0.amounts.0", "periods.0.amounts.1", "periods.0.amounts.2"]
    : [];
  const belowHeader = isStacked
    ? ["periods.0.label", "arrangement.termBoundaryLabel"]
    : ["periods.0.label", "periods.1.label"];
  return [
    {
      slotId: "arrangement.label",
      below: ["money.unitLabel", "copy.receipts", ...belowHeader],
    },
    {
      slotId: "money.unitLabel",
      above: ["arrangement.label"],
      below: ["copy.receipts", ...belowHeader],
    },
    {
      slotId: "copy.receipts",
      above: ["arrangement.label", "money.unitLabel"],
      below: belowHeader,
    },
    {
      slotId: "periods.0.label",
      above: HEADER_IDS,
      right: isStacked
        ? ["arrangement.termBoundaryLabel"]
        : ["periods.1.label"],
    },
    ..._buildAmountRelations(input, 0),
    {
      slotId: "periods.1.label",
      above: isStacked ? [...period0Amounts, "periods.0.label"] : HEADER_IDS,
      ...(isStacked
        ? { right: ["arrangement.termBoundaryLabel"] }
        : { left: ["periods.0.label"] }),
    },
    ..._buildAmountRelations(input, 1),
  ];
}

function _buildTermAndRulerRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const isStacked = input.arrangementLayout === "stacked";
  const period1Amounts = input.showAmounts
    ? ["periods.1.amounts.0", "periods.1.amounts.1", "periods.1.amounts.2"]
    : [];
  const leftOfStackedTerm = [
    "periods.0.label",
    "periods.1.label",
    ...(input.showAmounts
      ? ["periods.0.amounts.2", "periods.1.amounts.2"]
      : []),
  ];
  return [
    {
      slotId: "arrangement.termBoundaryLabel",
      above: isStacked
        ? HEADER_IDS
        : [...period1Amounts, "periods.1.label", ...HEADER_IDS],
      ...(isStacked ? { left: leftOfStackedTerm } : {}),
      below: isStacked
        ? ["copy.retained", "copy.example"]
        : ["copy.distribution", "copy.retained", "copy.example"],
    },
    {
      slotId: "ruler.start",
      right: ["ruler.end"],
      below: ["copy.operating", "copy.distribution", "copy.example"],
    },
    {
      slotId: "ruler.end",
      left: ["ruler.start"],
      below: ["copy.operating", "copy.distribution", "copy.example"],
    },
  ];
}

function _buildLegendRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const isStacked = input.arrangementLayout === "stacked";
  return [
    {
      slotId: "copy.operating",
      above: ["ruler.start", "ruler.end"],
      right: ["copy.distribution", "copy.retained"],
      below: ["copy.example"],
    },
    {
      slotId: "copy.distribution",
      above: isStacked
        ? ["ruler.start", "ruler.end"]
        : ["ruler.start", "ruler.end", "arrangement.termBoundaryLabel"],
      left: ["copy.operating"],
      right: ["copy.retained"],
      below: ["copy.example"],
    },
    {
      slotId: "copy.retained",
      above: ["arrangement.termBoundaryLabel"],
      left: ["copy.operating", "copy.distribution"],
      below: ["copy.example"],
    },
    {
      slotId: "copy.example",
      above: [
        ...LEGEND_IDS,
        "ruler.start",
        "ruler.end",
        "arrangement.termBoundaryLabel",
      ],
    },
  ];
}

function _buildClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    ..._buildHeaderAndPeriodRelations(input),
    ..._buildTermAndRulerRelations(input),
    ..._buildLegendRelations(input),
  ];
}

const HEADER_SPECS = [
  {
    fieldPath: ["arrangement", "label"] as const,
    y: 45,
    fontSize: 18 as const,
    maxLines: 2,
  },
  {
    fieldPath: ["money", "unitLabel"] as const,
    y: 90,
    fontSize: 14 as const,
    maxLines: 1,
  },
  {
    fieldPath: ["copy", "receipts"] as const,
    y: 125,
    fontSize: 14 as const,
    maxLines: 2,
  },
] as const;

function _createHeaderSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const headerBottom =
    (input.arrangementLayout === "stacked" ? 155 : 195) + 45 - 0.5;
  const availableBounds = createRevenueBounds({
    left: 0,
    top: 0,
    right: STOCK_TEXT_CANVAS.width,
    bottom: headerBottom,
  });
  const texts = [
    input.arrangement.label,
    input.money.unitLabel,
    input.copy.receipts,
  ];
  return HEADER_SPECS.map((spec, index) => {
    return {
      ...getStockLabelSlot(
        theme,
        REVENUE_SHARE_ITEM,
        spec.fieldPath,
        texts[index],
        60,
        spec.y,
        840,
        spec.fontSize,
        spec.maxLines,
      ),
      availableBounds,
    };
  });
}

/**
 * Declares every painted text slot for `term-limited-revenue-share` in authored
 * viewBox coordinates, shared by Node preflight and SVG rendering.
 */
export function getTermLimitedRevenueShareTextSlots({
  input,
  theme,
}: Readonly<SlotsOptions>): TextSlot[] {
  const metrics = getRevenueThemeMetrics(theme);
  const termOrigin = getRevenueTermOrigin(input.arrangementLayout);
  const termBoxes = getRevenueTermShapeBoxes(termOrigin, metrics);
  const exampleSlot = {
    ...getStockLabelSlot(
      theme,
      REVENUE_SHARE_ITEM,
      ["copy", "example"],
      input.copy.example,
      60,
      580,
      840,
      12,
      2,
    ),
    availableBounds: createRevenueBounds({
      left: 0,
      top: 512,
      right: STOCK_TEXT_CANVAS.width,
      bottom: STOCK_TEXT_CANVAS.height,
    }),
  };
  const declared = [
    ..._createHeaderSlots(input, theme),
    ...getRevenuePeriodSlots(input, theme, termBoxes),
    ...getRevenueLegendAndTermSlots(input, theme, termBoxes),
    exampleSlot,
  ];
  return [...withStockTextClearance(declared, _buildClearanceRelations(input))];
}
