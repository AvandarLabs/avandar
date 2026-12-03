import {
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  getMatchingPushdownRows,
  getPushdownThemeMetrics,
} from "../PredicatePushdownBoundaryTextGeometry";
import { getPushdownHeaderAndPredicateSlots } from "./getPushdownHeaderAndPredicateSlots";
import { getPushdownLedgerSlots } from "./getPushdownLedgerSlots";
import { getPushdownRowSlots } from "./getPushdownRowSlots";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "../PredicatePushdownBoundary.schema";

function _buildRowClearanceRelations(
  prefix: string,
  count: number,
): StockTextNeighbors[] {
  return Array.from({ length: count }, (_unused, index) => {
    return [
      { slotId: `${prefix}.${index}.id`, below: [`${prefix}.${index}.value`] },
      { slotId: `${prefix}.${index}.value`, above: [`${prefix}.${index}.id`] },
    ];
  }).flat();
}

function _buildLedgerRelations(showTotals: boolean): StockTextNeighbors[] {
  const base: StockTextNeighbors[] = [
    {
      slotId: "ledger.source.label",
      right: ["ledger.excluded.label"],
      below: showTotals ? ["ledger.source.total"] : undefined,
    },
    {
      slotId: "ledger.excluded.label",
      left: ["ledger.source.label"],
      right: ["ledger.transferred.label"],
      below: showTotals ? ["ledger.excluded.total"] : undefined,
    },
    {
      slotId: "ledger.transferred.label",
      left: ["ledger.excluded.label"],
      below: showTotals ? ["ledger.transferred.total"] : undefined,
    },
  ];
  if (!showTotals) {
    return base;
  }
  return [
    ...base,
    {
      slotId: "ledger.source.total",
      above: ["ledger.source.label"],
      right: ["ledger.excluded.total"],
    },
    {
      slotId: "ledger.excluded.total",
      above: ["ledger.excluded.label"],
      left: ["ledger.source.total"],
      right: ["ledger.transferred.total"],
    },
    {
      slotId: "ledger.transferred.total",
      above: ["ledger.transferred.label"],
      left: ["ledger.excluded.total"],
    },
  ];
}

function _buildHeaderAndPredicateRelations(): StockTextNeighbors[] {
  return [
    { slotId: "copy.context", below: ["copy.source", "copy.result"] },
    { slotId: "copy.source", above: ["copy.context"], right: ["copy.result"] },
    {
      slotId: "copy.result",
      above: ["copy.context"],
      left: ["copy.source"],
      below: ["labels.condition", "labels.destination"],
    },
    {
      slotId: "labels.condition",
      above: ["copy.context", "copy.result"],
      below: ["labels.destination"],
    },
    { slotId: "labels.source", right: ["labels.destination"] },
    {
      slotId: "labels.destination",
      above: ["copy.result", "labels.condition"],
      left: ["labels.source"],
    },
    {
      slotId: "predicate.label",
      below: ["predicate.expression", "predicate.unit"],
    },
    {
      slotId: "predicate.expression",
      above: ["predicate.label"],
      right: ["predicate.unit"],
    },
    {
      slotId: "predicate.unit",
      above: ["predicate.label"],
      left: ["predicate.expression"],
    },
  ];
}

/**
 * Declares every painted text slot for `predicate-pushdown-boundary` using pure
 * authored geometry and full-timeline motion bounds.
 *
 * Called by `predicatePushdownBoundaryContract` for Node preflight and by
 * `PredicatePushdownBoundary` for checked SVG drawing.
 */
export function getPredicatePushdownTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): TextSlot[] {
  const metrics = getPushdownThemeMetrics(theme);
  const matches = getMatchingPushdownRows(input);
  const rawSlots: TextSlot[] = [
    ...getPushdownHeaderAndPredicateSlots(input, theme, metrics),
    ...getPushdownRowSlots(input, theme, metrics),
    ...getPushdownLedgerSlots(input, theme, metrics),
  ];
  const relations: StockTextNeighbors[] = [
    ..._buildHeaderAndPredicateRelations(),
    ..._buildRowClearanceRelations("sourceRows", input.rows.length),
    ..._buildRowClearanceRelations("transferRows", matches.length),
    ..._buildLedgerRelations(input.showTotals),
  ];
  return [...withStockTextClearance(rawSlots, relations)];
}
