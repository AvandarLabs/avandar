import { OUTREACH_LEDGER_KEYS } from "../OutreachHouseholdRevisitsTextGeometry";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../OutreachHouseholdRevisits.schema";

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

function _createLedgerPairs(visibleKeys: readonly string[]): DirectedPair[] {
  const ledgerValues = visibleKeys.map((key) => {
    return `ledger.${key}.value`;
  });
  const ledgerCopies = visibleKeys.map((key) => {
    return `copy.${key}`;
  });
  const mapLedgerValues = visibleKeys
    .filter((key) => {
      return key !== "unvisited" && key !== "denominator";
    })
    .map((key) => {
      return `ledger.${key}.value`;
    });
  return [
    ..._createVerticalBandPairs(["copy.map"], mapLedgerValues),
    ..._createTransitiveChain(ledgerValues, "horizontal"),
    ..._createTransitiveChain(ledgerCopies, "horizontal"),
    ...visibleKeys.map((key) => {
      return {
        first: `ledger.${key}.value`,
        second: `copy.${key}`,
        axis: "vertical" as const,
      };
    }),
  ];
}

function _createHouseholdPairs(
  listIndices: readonly string[],
  listLabels: readonly string[],
): DirectedPair[] {
  const rowHorizontal = listIndices.map((slotId, index) => {
    return {
      first: slotId,
      second: listLabels[index],
      axis: "horizontal" as const,
    };
  });
  return [
    ..._createTransitiveChain(listIndices, "vertical"),
    ..._createVerticalBandPairs(listIndices, [
      "ledger.noContact.value",
      "copy.noContact",
    ]),
    ..._createTransitiveChain(listLabels, "vertical"),
    ..._createVerticalBandPairs(listLabels, [
      "ledger.unvisited.value",
      "copy.unvisited",
      "ledger.denominator.value",
      "copy.denominator",
    ]),
    ...rowHorizontal,
  ];
}

/**
 * Returns symmetric transitive directional text-to-text clearance relations
 * for `getOutreachHouseholdRevisitsTextSlots`.
 */
export function getOutreachClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const visibleKeys = input.showUniqueLedger
    ? [...OUTREACH_LEDGER_KEYS]
    : OUTREACH_LEDGER_KEYS.slice(2);
  const listIndices = input.households.map((_household, index) => {
    return `households.${index}.listIndex`;
  });
  const listLabels = input.households.map((_household, index) => {
    return `households.${index}.label`;
  });
  const mapIndices = input.households.map((_household, index) => {
    return `households.${index}.mapIndex`;
  });
  const ledgerValues = visibleKeys.map((key) => {
    return `ledger.${key}.value`;
  });
  const ledgerCopies = visibleKeys.map((key) => {
    return `copy.${key}`;
  });
  return _createSymmetricRelations(
    [
      "sceneLabel",
      "copy.map",
      ...mapIndices,
      ...listIndices,
      ...listLabels,
      ...ledgerValues,
      ...ledgerCopies,
    ],
    [
      ..._createVerticalBandPairs(
        ["sceneLabel"],
        ["copy.map", ...listIndices, ...listLabels, ...ledgerValues],
      ),
      ..._createHouseholdPairs(listIndices, listLabels),
      ..._createLedgerPairs(visibleKeys),
    ],
  );
}
