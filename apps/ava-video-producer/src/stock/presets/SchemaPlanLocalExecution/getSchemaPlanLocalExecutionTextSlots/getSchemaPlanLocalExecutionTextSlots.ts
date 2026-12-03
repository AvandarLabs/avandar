import {
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { getPlanThemeMetrics } from "../SchemaPlanLocalExecutionTextGeometry";
import { getPlanCaptionSlots } from "./getPlanCaptionSlots";
import { getPlanExchangeAndResultSlots } from "./getPlanExchangeAndResultSlots";
import { getPlanLocalRowSlots } from "./getPlanLocalRowSlots";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "../SchemaPlanLocalExecution.schema";

function _buildCaptionAndExchangeRelations(): StockTextNeighbors[] {
  return [
    { slotId: "boundaryLabels.local", right: ["boundaryLabels.remote"] },
    { slotId: "boundaryLabels.remote", left: ["boundaryLabels.local"] },
    { slotId: "copy.context", below: ["copy.before", "copy.after"] },
    { slotId: "copy.before", above: ["copy.context"] },
    { slotId: "copy.after", above: ["copy.context"] },
    { slotId: "boundaryLabels.inbound", below: ["boundaryLabels.outbound"] },
    { slotId: "boundaryLabels.outbound", above: ["boundaryLabels.inbound"] },
    {
      slotId: "outbound.question",
      below: ["outbound.category", "outbound.measure"],
    },
    {
      slotId: "outbound.category",
      above: ["outbound.question"],
      right: ["outbound.measure"],
    },
    {
      slotId: "outbound.measure",
      above: ["outbound.question"],
      left: ["outbound.category"],
    },
  ];
}

function _buildLocalRowCellRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  if (!input.showRows) {
    return [];
  }
  return input.rows.flatMap((_row, index) => {
    return [
      {
        slotId: `localRows.${index}.category`,
        right: [`localRows.${index}.value`],
      },
      {
        slotId: `localRows.${index}.value`,
        left: [`localRows.${index}.category`],
      },
    ];
  });
}

function _buildLocalTableAndResultRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    {
      slotId: "localRows.categoryHeader",
      right: ["localRows.measureHeader"],
    },
    {
      slotId: "localRows.measureHeader",
      left: ["localRows.categoryHeader"],
      above: ["localResult.equals", "localResult.category"],
    },
    {
      slotId: "boundaryLabels.result",
      below: ["localResult.value", "localResult.category"],
    },
    {
      slotId: "localResult.value",
      above: ["boundaryLabels.result"],
      below: ["localResult.equals", "localResult.category"],
    },
    {
      slotId: "localResult.equals",
      above: ["localResult.value"],
      right: ["localResult.category"],
      below: ["localRows.measureHeader"],
    },
    {
      slotId: "localResult.category",
      above: ["localResult.value"],
      left: ["localResult.equals"],
      below: ["localRows.measureHeader"],
    },
    ..._buildLocalRowCellRelations(input),
  ];
}

/**
 * Declares every painted text slot for `schema-plan-local-execution` using pure
 * authored geometry and full-timeline exchange motion bounds.
 *
 * Called by `schemaPlanLocalExecutionContract` for Node preflight and by
 * `SchemaPlanLocalExecution` for checked SVG drawing.
 */
export function getSchemaPlanLocalExecutionTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): TextSlot[] {
  const metrics = getPlanThemeMetrics(theme);
  const rawSlots: TextSlot[] = [
    ...getPlanCaptionSlots(input, theme, metrics),
    ...getPlanLocalRowSlots(input, theme, metrics),
    ...getPlanExchangeAndResultSlots(input, theme, metrics),
  ];
  const relations: StockTextNeighbors[] = [
    ..._buildCaptionAndExchangeRelations(),
    ..._buildLocalTableAndResultRelations(input),
  ];
  return withStockTextClearance(rawSlots, relations).map((slot) => {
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
