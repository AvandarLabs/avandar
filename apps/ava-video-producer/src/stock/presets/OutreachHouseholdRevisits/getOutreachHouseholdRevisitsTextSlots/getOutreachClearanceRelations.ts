import { OUTREACH_LEDGER_KEYS } from "../OutreachHouseholdRevisitsTextGeometry";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../OutreachHouseholdRevisits.schema";

function _getHouseholdListRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const lastIndex = input.households.length - 1;
  return input.households.flatMap((_household, index) => {
    const prevIdx = index > 0 ? index - 1 : undefined;
    const nextIdx = index < lastIndex ? index + 1 : undefined;
    const belowRightLedger =
      index === lastIndex
        ? ["ledger.unvisited.value", "ledger.denominator.value"]
        : [];
    return [
      {
        slotId: `households.${index}.listIndex`,
        above: [
          prevIdx === undefined
            ? "sceneLabel"
            : `households.${prevIdx}.listIndex`,
        ],
        below:
          nextIdx === undefined
            ? ["ledger.unvisited.value"]
            : [`households.${nextIdx}.listIndex`],
        right: [`households.${index}.label`],
      },
      {
        slotId: `households.${index}.label`,
        above: [
          prevIdx === undefined ? "sceneLabel" : `households.${prevIdx}.label`,
        ],
        below:
          nextIdx === undefined
            ? belowRightLedger
            : [`households.${nextIdx}.label`],
        left: [`households.${index}.listIndex`],
      },
    ];
  });
}

function _getLedgerRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const visibleKeys = input.showUniqueLedger
    ? [...OUTREACH_LEDGER_KEYS]
    : OUTREACH_LEDGER_KEYS.slice(2);
  const lastIndex = input.households.length - 1;
  return visibleKeys.flatMap((key, idx) => {
    const prevKey = idx > 0 ? visibleKeys[idx - 1] : undefined;
    const nextKey =
      idx + 1 < visibleKeys.length ? visibleKeys[idx + 1] : undefined;
    const above =
      key === "unvisited"
        ? [`households.${lastIndex}.listIndex`, `households.${lastIndex}.label`]
        : key === "denominator"
          ? [`households.${lastIndex}.label`]
          : [];
    return [
      {
        slotId: `ledger.${key}.value`,
        above,
        below: [`copy.${key}`],
        left: prevKey ? [`ledger.${prevKey}.value`] : [],
        right: nextKey ? [`ledger.${nextKey}.value`] : [],
      },
      {
        slotId: `copy.${key}`,
        above: [`ledger.${key}.value`],
        left: prevKey ? [`copy.${prevKey}`] : [],
        right: nextKey ? [`copy.${nextKey}`] : [],
      },
    ];
  });
}

/**
 * Returns symmetric directional text-to-text clearance relations for
 * `getOutreachHouseholdRevisitsTextSlots`.
 */
export function getOutreachClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    {
      slotId: "sceneLabel",
      below: ["copy.map", "households.0.listIndex", "households.0.label"],
    },
    { slotId: "copy.map", above: ["sceneLabel"] },
    ..._getHouseholdListRelations(input),
    ..._getLedgerRelations(input),
  ];
}
