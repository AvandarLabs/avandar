import { MOBILE_CLINIC_LEDGER_KEYS } from "../MobileClinicRelocationTextGeometry";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../MobileClinicRelocation.schema";

function _getAppointmentRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return input.slots.map((_slot, index) => {
    return {
      slotId: `slots.${index}.label`,
      above: [index === 0 ? "copy.map" : `slots.${index - 1}.label`],
      below: index + 1 < input.slots.length ? [`slots.${index + 1}.label`] : [],
    };
  });
}

function _getPeopleRelations(
  input: Readonly<Input>,
  visibleLedgerKeys: readonly string[],
): StockTextNeighbors[] {
  const ledgerValues = visibleLedgerKeys.map((key) => {
    return `ledger.${key}.value`;
  });
  return input.people.map((_person, index) => {
    return {
      slotId: `people.${index}.label`,
      left: index > 0 ? [`people.${index - 1}.label`] : [],
      right:
        index + 1 < input.people.length ? [`people.${index + 1}.label`] : [],
      below: ledgerValues,
    };
  });
}

function _getLedgerRelations(
  input: Readonly<Input>,
  visibleLedgerKeys: readonly string[],
): StockTextNeighbors[] {
  const peopleIds = input.people.map((_person, index) => {
    return `people.${index}.label`;
  });
  return visibleLedgerKeys.flatMap((key, index) => {
    const prevKey = index > 0 ? visibleLedgerKeys[index - 1] : undefined;
    const nextKey =
      index + 1 < visibleLedgerKeys.length
        ? visibleLedgerKeys[index + 1]
        : undefined;
    return [
      {
        slotId: `ledger.${key}.value`,
        above: peopleIds,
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
 * `getMobileClinicRelocationTextSlots`.
 */
export function getMobileClinicClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const visibleLedgerKeys = input.showSlotLedger
    ? [...MOBILE_CLINIC_LEDGER_KEYS]
    : MOBILE_CLINIC_LEDGER_KEYS.slice(0, 3);
  return [
    { slotId: "sceneLabel", below: ["copy.map"] },
    {
      slotId: "copy.map",
      above: ["sceneLabel"],
      below: ["sites.0.label", "slots.0.label"],
    },
    { slotId: "sites.0.label", above: ["copy.map"], below: ["sites.1.label"] },
    {
      slotId: "sites.1.label",
      above: ["sites.0.label"],
      below: ["copy.clinic"],
    },
    { slotId: "copy.clinic", above: ["sites.1.label"] },
    ..._getAppointmentRelations(input),
    ..._getPeopleRelations(input, visibleLedgerKeys),
    ..._getLedgerRelations(input, visibleLedgerKeys),
  ];
}
