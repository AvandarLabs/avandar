import { propEq } from "@avandar/utils";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockTextPaint,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  CHART_LABEL_END_X,
  CHART_LABEL_START_X,
  CHART_ROW_START_Y,
  CHART_ROW_STEP_Y,
  getChartFocusThemeMetrics,
} from "../ChartFocusEditTextGeometry";
import { getChartCategorySlots } from "./getChartCategorySlots";
import {
  getChartHeaderAndScaleSlots,
  getChartUnitLabelSlot,
} from "./getChartHeaderAndScaleSlots";
import type { TextBounds } from "../../../../textMetrics/textMetrics.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "../ChartFocusEdit.schema";

function _getWorldLabelPaint(
  slot: TextSlot,
  index: number,
  movesDirect: boolean,
): TextBounds | undefined {
  const localPaint = getStockTextPaint(slot);
  if (!localPaint) {
    return undefined;
  }
  const worldY = CHART_ROW_START_Y + index * CHART_ROW_STEP_Y + 15;
  const maxX = movesDirect ? CHART_LABEL_END_X : CHART_LABEL_START_X;
  return {
    xMin: localPaint.xMin + CHART_LABEL_START_X,
    xMax: localPaint.xMax + maxX,
    yMin: localPaint.yMin + worldY,
    yMax: localPaint.yMax + worldY,
    width: localPaint.width + (maxX - CHART_LABEL_START_X),
    height: localPaint.height,
  };
}

function _overlapsHorizontally(
  first: TextBounds | undefined,
  second: TextBounds | undefined,
): boolean {
  if (!first || !second) {
    return false;
  }
  return first.xMin < second.xMax && first.xMax > second.xMin;
}

function _buildContextRelation(
  contextId: string | undefined,
  focusIndex: number,
  valueIds: readonly string[],
  overlappingValues: ReadonlySet<string>,
): StockTextNeighbors[] {
  if (!contextId) {
    return [];
  }
  const aboveValues = valueIds.slice(0, focusIndex).filter((id) => {
    return overlappingValues.has(id);
  });
  const belowValues = valueIds.slice(focusIndex).filter((id) => {
    return overlappingValues.has(id);
  });
  return [
    {
      slotId: contextId,
      above: [
        "headings.title",
        "headings.before",
        "headings.after",
        ...aboveValues,
      ],
      below: belowValues.length ? belowValues : undefined,
    },
  ];
}

function _buildValueAndContextRelations(
  valueIds: readonly string[],
  focusIndex: number,
  contextId: string | undefined,
  paints: ReadonlyMap<string, TextBounds | undefined>,
): StockTextNeighbors[] {
  const contextPaint = contextId ? paints.get(contextId) : undefined;
  const overlappingValues = new Set(
    valueIds.filter((id) => {
      return _overlapsHorizontally(paints.get(id), contextPaint);
    }),
  );
  const valueRelations = valueIds.map((id, index) => {
    const hitsContext = Boolean(contextId) && overlappingValues.has(id);
    const above = [
      "headings.title",
      "headings.before",
      "headings.after",
      ...valueIds.slice(0, index),
      ...(hitsContext && contextId && focusIndex <= index ? [contextId] : []),
    ];
    const below = [
      ...valueIds.slice(index + 1),
      ...(hitsContext && contextId && focusIndex > index ? [contextId] : []),
    ];
    return { slotId: id, above, below: below.length ? below : undefined };
  });
  return [
    ...valueRelations,
    ..._buildContextRelation(
      contextId,
      focusIndex,
      valueIds,
      overlappingValues,
    ),
  ];
}

function _getFocusIndex(input: Readonly<Input>): number {
  if (input.treatment === "direct-labels") {
    return -1;
  }
  return input.categories.findIndex((category) => {
    return category.id === input.focusId;
  });
}

function _buildWorldRelations(
  input: Readonly<Input>,
  slots: readonly TextSlot[],
): StockTextNeighbors[] {
  const focusIndex = _getFocusIndex(input);
  const contextId =
    focusIndex >= 0 ? `categories.${focusIndex}.contextHeading` : undefined;
  const valueIds = input.showValueLabels
    ? input.categories.map((_category, index) => {
        return `categories.${index}.value`;
      })
    : [];
  const paints = new Map(
    slots.map((slot) => {
      return [slot.slotId, getStockTextPaint(slot)];
    }),
  );
  const belowHeadings = [
    ...(contextId ? [contextId] : []),
    ...valueIds,
    "scale.min",
    "scale.max",
  ];
  return [
    {
      slotId: "headings.title",
      below: ["headings.before", "headings.after", ...belowHeadings],
    },
    {
      slotId: "headings.before",
      above: ["headings.title"],
      below: belowHeadings,
    },
    {
      slotId: "headings.after",
      above: ["headings.title"],
      below: belowHeadings,
    },
    { slotId: "scale.min", right: ["scale.max"], below: ["unitLabel"] },
    { slotId: "scale.max", left: ["scale.min"], below: ["unitLabel"] },
    { slotId: "unitLabel", above: ["scale.min", "scale.max"] },
    ..._buildValueAndContextRelations(valueIds, focusIndex, contextId, paints),
  ];
}

function _getHeadingBottom(slots: readonly TextSlot[]): number {
  return Math.max(
    0,
    ...["headings.title", "headings.before", "headings.after"].flatMap((id) => {
      const slot = slots.find((candidate) => {
        return candidate.slotId === id;
      });
      const paint = slot ? getStockTextPaint(slot) : undefined;
      return paint ? [paint.yMax] : [];
    }),
  );
}

function _getLabelVerticalWindow(
  index: number,
  worldY: number,
  headingBottom: number,
  labelWorldPaints: ReadonlyArray<TextBounds | undefined>,
  unitPaint: TextBounds | undefined,
  availableBounds: StockTextRectangle,
): StockTextRectangle {
  const prevBottom = Math.max(
    headingBottom,
    ...labelWorldPaints.slice(0, index).flatMap((paint) => {
      return paint ? [paint.yMax] : [];
    }),
  );
  const hitsUnit = _overlapsHorizontally(labelWorldPaints[index], unitPaint);
  const nextTop = Math.min(
    600,
    ...labelWorldPaints.slice(index + 1).flatMap((paint) => {
      return paint ? [paint.yMin] : [];
    }),
    ...(hitsUnit && unitPaint ? [unitPaint.yMin] : []),
  );
  return getIntersectedStockBounds(availableBounds, {
    x: availableBounds.x,
    y: prevBottom - worldY,
    width: availableBounds.width,
    height: Math.max(0.01, nextTop - prevBottom),
  });
}

function _applyLabelWorldClearance(
  slots: readonly TextSlot[],
  input: Readonly<Input>,
): TextSlot[] {
  const movesDirect = input.treatment !== "focus";
  const labelWorldPaints = input.categories.map((_category, index) => {
    const slot = slots.find((candidate) => {
      return candidate.slotId === `categories.${index}.label`;
    });
    return slot ? _getWorldLabelPaint(slot, index, movesDirect) : undefined;
  });
  const headingBottom = _getHeadingBottom(slots);
  const unitSlot = slots.find(propEq("slotId", "unitLabel"));
  const unitPaint = unitSlot ? getStockTextPaint(unitSlot) : undefined;
  return slots.map((slot) => {
    if (
      !slot.slotId.startsWith("categories.") ||
      !slot.slotId.endsWith(".label") ||
      !slot.availableBounds
    ) {
      return slot;
    }
    const index = Number(slot.fieldPath[1]);
    const worldY = CHART_ROW_START_Y + index * CHART_ROW_STEP_Y + 15;
    return {
      ...slot,
      availableBounds: _getLabelVerticalWindow(
        index,
        worldY,
        headingBottom,
        labelWorldPaints,
        unitPaint,
        slot.availableBounds,
      ),
    };
  });
}

/**
 * Declares every painted text slot for `chart-focus-edit` using pure authored
 * plot, scale, direct-label travel, before-guide, and context geometry.
 *
 * Called by `chartFocusEditContract` for Node preflight and by
 * `ChartFocusEdit` for checked SVG drawing.
 */
export function getChartFocusEditTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): TextSlot[] {
  const metrics = getChartFocusThemeMetrics(theme);
  const rawSlots: TextSlot[] = [
    ...getChartHeaderAndScaleSlots(input, theme, metrics),
    ...getChartCategorySlots(input, theme, metrics),
    getChartUnitLabelSlot(input, theme, metrics),
  ];
  const worldCleared = withStockTextClearance(
    rawSlots,
    _buildWorldRelations(input, rawSlots),
  );
  return _applyLabelWorldClearance(worldCleared, input).map((slot) => {
    if (!slot.availableBounds) {
      return slot;
    }
    return {
      ...slot,
      availableBounds: {
        ...slot.availableBounds,
        width: Math.max(0.01, slot.availableBounds.width),
        height: Math.max(0.01, slot.availableBounds.height),
      },
    };
  });
}
