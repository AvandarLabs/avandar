import { MOBILE_CLINIC_LEDGER_KEYS } from "../MobileClinicRelocationTextGeometry";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../MobileClinicRelocation.schema";

type DirectedPair = Readonly<{
  first: string;
  second: string;
  axis: "vertical" | "horizontal";
}>;

function _createSymmetricRelations(
  slotIds: readonly string[],
  pairs: readonly DirectedPair[],
): StockTextNeighbors[] {
  const relationMap = new Map(
    slotIds.map((slotId) => {
      return [
        slotId,
        {
          above: new Set<string>(),
          below: new Set<string>(),
          left: new Set<string>(),
          right: new Set<string>(),
        },
      ];
    }),
  );
  pairs.forEach(({ first, second, axis }) => {
    const firstEntry = relationMap.get(first);
    const secondEntry = relationMap.get(second);
    if (!firstEntry || !secondEntry || first === second) {
      return;
    }
    if (axis === "vertical") {
      firstEntry.below.add(second);
      secondEntry.above.add(first);
    } else {
      firstEntry.right.add(second);
      secondEntry.left.add(first);
    }
  });
  return slotIds.map((slotId) => {
    const entry = relationMap.get(slotId);
    return {
      slotId,
      above: [...(entry?.above ?? [])],
      below: [...(entry?.below ?? [])],
      left: [...(entry?.left ?? [])],
      right: [...(entry?.right ?? [])],
    };
  });
}

function _createTransitiveChain(
  ids: readonly string[],
  axis: "vertical" | "horizontal",
): DirectedPair[] {
  return ids.flatMap((first, firstIndex) => {
    return ids.slice(firstIndex + 1).map((second) => {
      return { first, second, axis };
    });
  });
}

function _createVerticalBandPairs(
  topIds: readonly string[],
  bottomIds: readonly string[],
): DirectedPair[] {
  return topIds.flatMap((first) => {
    return bottomIds.map((second) => {
      return { first, second, axis: "vertical" as const };
    });
  });
}

function _createPeopleBelowPairs(
  input: Readonly<Input>,
  visibleLedgerKeys: readonly string[],
): DirectedPair[] {
  return input.people.flatMap((_person, personIndex) => {
    const personX = 42 + personIndex * 114;
    return visibleLedgerKeys.flatMap((key, ledgerIndex) => {
      const ledgerX = 50 + ledgerIndex * 180;
      const overlaps = personX < ledgerX + 165 && ledgerX < personX + 110;
      if (!overlaps) {
        return [];
      }
      return [
        {
          first: `people.${personIndex}.label`,
          second: `ledger.${key}.value`,
          axis: "vertical" as const,
        },
        {
          first: `people.${personIndex}.label`,
          second: `copy.${key}`,
          axis: "vertical" as const,
        },
      ];
    });
  });
}

function _createSiteAndClinicPairs(
  peopleIds: readonly string[],
  rightLedger: readonly string[],
): DirectedPair[] {
  const siteColumn = ["sites.0.label", "sites.1.label", "copy.clinic"];
  return [
    ..._createTransitiveChain(siteColumn, "vertical"),
    ..._createVerticalBandPairs(
      ["sites.0.label", "sites.1.label"],
      [
        ...peopleIds.slice(4, 5),
        "ledger.unbooked.value",
        ...rightLedger.slice(0, 1),
      ],
    ),
    ..._createVerticalBandPairs(
      ["copy.clinic"],
      [
        ...peopleIds.slice(0, 5),
        "ledger.people.value",
        "ledger.booked.value",
        "ledger.unbooked.value",
      ],
    ),
  ];
}

function _createUpperMapPairs(
  slotIds: readonly string[],
  peopleIds: readonly string[],
  visibleLedgerKeys: readonly string[],
): DirectedPair[] {
  const siteColumn = ["sites.0.label", "sites.1.label", "copy.clinic"];
  const ledgerValues = visibleLedgerKeys.map((key) => {
    return `ledger.${key}.value`;
  });
  const rightLedger = visibleLedgerKeys
    .filter((key) => {
      return key === "slots" || key === "open";
    })
    .map((key) => {
      return `ledger.${key}.value`;
    });
  return [
    ..._createVerticalBandPairs(
      ["sceneLabel", "copy.map"],
      [...siteColumn, ...slotIds, ...peopleIds, ...ledgerValues],
    ),
    { first: "sceneLabel", second: "copy.map", axis: "vertical" },
    ..._createSiteAndClinicPairs(peopleIds, rightLedger),
    ..._createTransitiveChain(slotIds, "vertical"),
    ..._createVerticalBandPairs(slotIds, [
      ...peopleIds.slice(5),
      ...rightLedger,
    ]),
  ];
}

/**
 * Returns symmetric transitive directional text-to-text clearance relations
 * for `getMobileClinicRelocationTextSlots`.
 */
export function getMobileClinicClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const visibleLedgerKeys = input.showSlotLedger
    ? [...MOBILE_CLINIC_LEDGER_KEYS]
    : MOBILE_CLINIC_LEDGER_KEYS.slice(0, 3);
  const slotIds = input.slots.map((_slot, index) => {
    return `slots.${index}.label`;
  });
  const peopleIds = input.people.map((_person, index) => {
    return `people.${index}.label`;
  });
  const ledgerValues = visibleLedgerKeys.map((key) => {
    return `ledger.${key}.value`;
  });
  const ledgerCopies = visibleLedgerKeys.map((key) => {
    return `copy.${key}`;
  });
  const allIds = [
    "sceneLabel",
    "copy.map",
    "copy.clinic",
    "sites.0.label",
    "sites.1.label",
    ...slotIds,
    ...peopleIds,
    ...ledgerValues,
    ...ledgerCopies,
  ];
  const pairs: DirectedPair[] = [
    ..._createUpperMapPairs(slotIds, peopleIds, visibleLedgerKeys),
    ..._createTransitiveChain(peopleIds, "horizontal"),
    ..._createPeopleBelowPairs(input, visibleLedgerKeys),
    ..._createTransitiveChain(ledgerValues, "horizontal"),
    ..._createTransitiveChain(ledgerCopies, "horizontal"),
    ...visibleLedgerKeys.map((key) => {
      return {
        first: `ledger.${key}.value`,
        second: `copy.${key}`,
        axis: "vertical" as const,
      };
    }),
  ];
  return _createSymmetricRelations(allIds, pairs);
}
