import { MISSED_VISIT_OUTCOMES } from "../MissedVisitReconnectTextGeometry";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../MissedVisitReconnect.schema";

type DirectedPair = Readonly<{
  first: string;
  second: string;
  axis: "vertical" | "horizontal";
}>;

const PLACE_IDS: readonly string[] = [
  "places.homeLabel",
  "places.calendarLabel",
  "places.clinicLabel",
];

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

function _createOutcomePairs(input: Readonly<Input>): DirectedPair[] {
  if (!input.showOutcomeLedger) {
    return [];
  }
  const counts = MISSED_VISIT_OUTCOMES.map((outcome) => {
    return `outcomes.${outcome}.count`;
  });
  const copies = MISSED_VISIT_OUTCOMES.map((outcome) => {
    return `copy.${outcome}`;
  });
  const leftBottom = ["copy.group", "ledger.groupTotal"];
  const rightBottom = input.showAttemptCount
    ? ["copy.attempts", "ledger.attemptTotal"]
    : [];
  return [
    ..._createTransitiveChain(counts, "horizontal"),
    ..._createTransitiveChain(copies, "horizontal"),
    ...MISSED_VISIT_OUTCOMES.flatMap((outcome, index) => {
      const belowIds = index < 2 ? leftBottom : rightBottom;
      return [
        {
          first: `outcomes.${outcome}.count`,
          second: `copy.${outcome}`,
          axis: "vertical" as const,
        },
        ..._createVerticalBandPairs(
          [`outcomes.${outcome}.count`, `copy.${outcome}`],
          belowIds,
        ),
      ];
    }),
  ];
}

function _createLeftColumnPairs(
  input: Readonly<Input>,
  caseIds: readonly string[],
): DirectedPair[] {
  const leftColumn = ["places.homeLabel", ...caseIds];
  const leftBelow = [
    ...(input.showOutcomeLedger
      ? ["outcomes.unreached.count", "copy.unreached"]
      : []),
    "copy.group",
  ];
  return [
    ..._createTransitiveChain(leftColumn, "vertical"),
    ..._createVerticalBandPairs(leftColumn, leftBelow),
  ];
}

/**
 * Returns symmetric transitive directional text-to-text clearance relations
 * for `getMissedVisitReconnectTextSlots`.
 */
export function getMissedVisitClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const caseIds = input.cases.map((_item, index) => {
    return `cases.${index}.label`;
  });
  const outcomeIds = input.showOutcomeLedger
    ? MISSED_VISIT_OUTCOMES.flatMap((outcome) => {
        return [`outcomes.${outcome}.count`, `copy.${outcome}`];
      })
    : [];
  const bottomIds = [
    "copy.group",
    "ledger.groupTotal",
    ...(input.showAttemptCount ? ["copy.attempts", "ledger.attemptTotal"] : []),
  ];
  const sceneBelow = [
    ...PLACE_IDS,
    ...caseIds,
    ...outcomeIds,
    "copy.group",
    "ledger.groupTotal",
    ...(input.showAttemptCount ? ["copy.attempts"] : []),
  ];
  return _createSymmetricRelations(
    ["sceneLabel", ...PLACE_IDS, ...caseIds, ...outcomeIds, ...bottomIds],
    [
      ..._createVerticalBandPairs(["sceneLabel"], sceneBelow),
      ..._createTransitiveChain(PLACE_IDS, "horizontal"),
      ..._createLeftColumnPairs(input, caseIds),
      ..._createOutcomePairs(input),
      ..._createTransitiveChain(bottomIds, "horizontal"),
    ],
  );
}
