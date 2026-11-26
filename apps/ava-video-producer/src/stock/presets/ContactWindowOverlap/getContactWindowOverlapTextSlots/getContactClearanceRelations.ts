import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ContactWindowOverlap.schema";

type RelationEdge = Readonly<{
  from: string;
  to: string;
  direction: "above" | "below" | "left" | "right";
}>;

function _pairVertical(top: string, bottom: string): RelationEdge[] {
  return [
    { from: top, to: bottom, direction: "below" },
    { from: bottom, to: top, direction: "above" },
  ];
}

function _pairHorizontal(left: string, right: string): RelationEdge[] {
  return [
    { from: left, to: right, direction: "right" },
    { from: right, to: left, direction: "left" },
  ];
}

function _getTopAndAxisEdges(): RelationEdge[] {
  return [
    ..._pairVertical("sceneLabel", "copy.denominator"),
    ..._pairVertical("sceneLabel", "axis.venueLabel"),
    ..._pairHorizontal("copy.denominator", "axis.venueLabel"),
    ..._pairVertical("copy.denominator", "records.count"),
    ..._pairVertical("records.count", "axis.unitLabel"),
    ..._pairVertical("axis.venueLabel", "investigationWindow.label"),
    ..._pairHorizontal("records.count", "investigationWindow.label"),
    ..._pairHorizontal("axis.unitLabel", "axis.start"),
    ..._pairHorizontal("axis.start", "axis.end"),
    ..._pairVertical("investigationWindow.label", "axis.start"),
    ..._pairVertical("investigationWindow.label", "axis.end"),
  ];
}

function _getRibbonEdges(visibleRecords: readonly number[]): RelationEdge[] {
  return visibleRecords.flatMap((recordIndex, position) => {
    const firstToUnit =
      position === 0
        ? _pairVertical("axis.unitLabel", `records.${recordIndex}.label`)
        : [];
    const nextRecord =
      position + 1 < visibleRecords.length
        ? _pairVertical(
            `records.${recordIndex}.label`,
            `records.${visibleRecords[position + 1]}.label`,
          )
        : [];
    return [...firstToUnit, ...nextRecord];
  });
}

function _getLedgerEdges(
  input: Readonly<Input>,
  visibleRecords: readonly number[],
): RelationEdge[] {
  const lastRecord = visibleRecords[visibleRecords.length - 1];
  const ledgerTop = input.showOverlapFractions
    ? "ledger.0.count"
    : "ledger.0.label";
  const recordToLedger =
    lastRecord !== undefined
      ? _pairVertical(`records.${lastRecord}.label`, ledgerTop)
      : [];
  const columnEdges = [0, 1, 2].flatMap((index) => {
    const nextCol =
      index < 2
        ? [
            ..._pairHorizontal(
              `ledger.${index}.label`,
              `ledger.${index + 1}.label`,
            ),
            ...(input.showOverlapFractions
              ? _pairHorizontal(
                  `ledger.${index}.count`,
                  `ledger.${index + 1}.count`,
                )
              : []),
          ]
        : [];
    const countToLabel = input.showOverlapFractions
      ? _pairVertical(`ledger.${index}.count`, `ledger.${index}.label`)
      : [];
    return [
      ...countToLabel,
      ...nextCol,
      ..._pairVertical(`ledger.${index}.label`, "copy.qualifier"),
    ];
  });
  return [...recordToLedger, ...columnEdges];
}

function _collectBySlot(edges: readonly RelationEdge[]): StockTextNeighbors[] {
  const slotIds = [
    ...new Set(
      edges.map((edge) => {
        return edge.from;
      }),
    ),
  ];
  return slotIds.map((slotId) => {
    const matching = edges.filter((edge) => {
      return edge.from === slotId;
    });
    const pick = (direction: RelationEdge["direction"]) => {
      const targets = [
        ...new Set(
          matching
            .filter((edge) => {
              return edge.direction === direction;
            })
            .map((edge) => {
              return edge.to;
            }),
        ),
      ];
      return targets.length > 0 ? targets : undefined;
    };
    return {
      slotId,
      above: pick("above"),
      below: pick("below"),
      left: pick("left"),
      right: pick("right"),
    };
  });
}

/** Builds symmetric text-to-text clearance relations for overlap slots. */
export function getContactClearanceRelations(
  input: Readonly<Input>,
  options: Readonly<{ visibleRecords: readonly number[]; hasLedger: boolean }>,
): StockTextNeighbors[] {
  return _collectBySlot([
    ..._getTopAndAxisEdges(),
    ..._getRibbonEdges(options.visibleRecords),
    ...(options.hasLedger
      ? _getLedgerEdges(input, options.visibleRecords)
      : []),
  ]);
}
