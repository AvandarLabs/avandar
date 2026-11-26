import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ReferralReturnAcknowledgement.schema";

type RelationEdge = Readonly<{
  first: string;
  second: string;
  axis: "vertical" | "horizontal";
}>;

const LEDGER_STATES = [
  "waiting",
  "attendedOpen",
  "closed",
  "referrals",
  "attendance",
  "returned",
] as const;

function _createChainEdges(
  orderedIds: readonly string[],
  axis: "vertical" | "horizontal",
): RelationEdge[] {
  return orderedIds.flatMap((first, firstIndex) => {
    return orderedIds.slice(firstIndex + 1).map((second) => {
      return { first, second, axis };
    });
  });
}

function _getLedgerColumnChains(
  personIds: readonly string[],
): ReadonlyArray<readonly string[]> {
  return [
    [
      "sceneLabel",
      "services.referring",
      "ledger.waiting.value",
      "ledger.waiting.label",
    ],
    [
      "sceneLabel",
      "services.referring",
      ...personIds,
      "ledger.attendedOpen.value",
      "ledger.attendedOpen.label",
    ],
    ["sceneLabel", ...personIds, "ledger.closed.value", "ledger.closed.label"],
    [
      "sceneLabel",
      "services.receiving",
      "ledger.referrals.value",
      "ledger.referrals.label",
    ],
    [
      "sceneLabel",
      "services.receiving",
      "ledger.attendance.value",
      "ledger.attendance.label",
    ],
    [
      "sceneLabel",
      "services.receiving",
      "ledger.returned.value",
      "ledger.returned.label",
    ],
  ];
}

function _getLedgerEdges(
  showLedger: boolean,
  personIds: readonly string[],
): RelationEdge[] {
  if (!showLedger) {
    return [];
  }
  const valueIds = LEDGER_STATES.map((state) => {
    return `ledger.${state}.value`;
  });
  const labelIds = LEDGER_STATES.map((state) => {
    return `ledger.${state}.label`;
  });
  const verticalColumns = _getLedgerColumnChains(personIds).flatMap((chain) => {
    return _createChainEdges(chain, "vertical");
  });
  return [
    ...verticalColumns,
    ..._createChainEdges(valueIds, "horizontal"),
    ..._createChainEdges(labelIds, "horizontal"),
  ];
}

function _createSymmetricNeighbors(
  slotIds: readonly string[],
  edges: readonly RelationEdge[],
): StockTextNeighbors[] {
  return slotIds.map((slotId) => {
    const above = new Set<string>();
    const below = new Set<string>();
    const left = new Set<string>();
    const right = new Set<string>();
    edges.forEach((edge) => {
      if (edge.axis === "vertical") {
        if (edge.first === slotId) {
          below.add(edge.second);
        }
        if (edge.second === slotId) {
          above.add(edge.first);
        }
        return;
      }
      if (edge.first === slotId) {
        right.add(edge.second);
      }
      if (edge.second === slotId) {
        left.add(edge.first);
      }
    });
    return {
      slotId,
      above: [...above],
      below: [...below],
      left: [...left],
      right: [...right],
    };
  });
}

/** Returns symmetric transitive clearance relations for return slots. */
export function getReturnClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const personIds = input.referrals.map((_referral, index) => {
    return `referrals.${index}.personLabel`;
  });
  const captionIds = input.showLedger
    ? []
    : input.referrals.map((_referral, index) => {
        return `referrals.${index}.stateCaption`;
      });
  const ledgerIds = input.showLedger
    ? LEDGER_STATES.flatMap((state) => {
        return [`ledger.${state}.value`, `ledger.${state}.label`];
      })
    : [];
  const allIds = [
    "sceneLabel",
    "services.referring",
    "services.receiving",
    ...personIds,
    ...captionIds,
    ...ledgerIds,
  ];
  const edges: RelationEdge[] = [
    ..._createChainEdges(
      ["sceneLabel", "services.referring", ...personIds],
      "vertical",
    ),
    ..._createChainEdges(["sceneLabel", "services.receiving"], "vertical"),
    ..._createChainEdges(["sceneLabel", ...captionIds], "vertical"),
    {
      first: "services.referring",
      second: "services.receiving",
      axis: "horizontal",
    },
    ..._getLedgerEdges(input.showLedger, personIds),
  ];
  return _createSymmetricNeighbors(allIds, edges);
}
