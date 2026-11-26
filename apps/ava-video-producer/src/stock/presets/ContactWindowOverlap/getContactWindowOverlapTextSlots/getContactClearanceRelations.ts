import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ContactWindowOverlap.schema";

type RelationEdge = Readonly<{
  from: string;
  to: string;
  direction: "above" | "below" | "left" | "right";
}>;

type ContactClearanceOptions = Readonly<{
  visibleRecords: readonly number[];
  hasLedger: boolean;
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

function _pairVerticalBands(
  bands: ReadonlyArray<readonly string[]>,
): RelationEdge[] {
  return bands.flatMap((topBand, topIndex) => {
    return bands.slice(topIndex + 1).flatMap((bottomBand) => {
      return topBand.flatMap((topId) => {
        return bottomBand.flatMap((bottomId) => {
          return _pairVertical(topId, bottomId);
        });
      });
    });
  });
}

function _pairHorizontalChain(ids: readonly string[]): RelationEdge[] {
  return ids.flatMap((leftId, leftIndex) => {
    return ids.slice(leftIndex + 1).flatMap((rightId) => {
      return _pairHorizontal(leftId, rightId);
    });
  });
}

function _getLeftColumnBands(
  input: Readonly<Input>,
  options: ContactClearanceOptions,
): string[][] {
  const recordBands = options.visibleRecords.map((recordIndex) => {
    return [`records.${recordIndex}.label`];
  });
  const ledgerBands = options.hasLedger
    ? [
        ...(input.showOverlapFractions ? [["ledger.0.count"]] : []),
        ["ledger.0.label"],
      ]
    : [];
  return [
    ["sceneLabel"],
    ["copy.denominator"],
    ["records.count"],
    ["axis.unitLabel"],
    ...recordBands,
    ...ledgerBands,
    ["copy.qualifier"],
  ];
}

function _getRightColumnBands(
  input: Readonly<Input>,
  options: ContactClearanceOptions,
): string[][] {
  const ledgerBands = options.hasLedger
    ? [
        ...(input.showOverlapFractions
          ? [["ledger.1.count", "ledger.2.count"]]
          : []),
        ["ledger.1.label", "ledger.2.label"],
      ]
    : [];
  return [
    ["sceneLabel"],
    ["axis.venueLabel"],
    ["investigationWindow.label"],
    ["axis.start", "axis.end"],
    ...ledgerBands,
    ["copy.qualifier"],
  ];
}

function _getHorizontalEdges(
  input: Readonly<Input>,
  hasLedger: boolean,
): RelationEdge[] {
  const ledgerEdges = hasLedger
    ? [
        ..._pairHorizontalChain([
          "ledger.0.label",
          "ledger.1.label",
          "ledger.2.label",
        ]),
        ...(input.showOverlapFractions
          ? _pairHorizontalChain([
              "ledger.0.count",
              "ledger.1.count",
              "ledger.2.count",
            ])
          : []),
      ]
    : [];
  return [
    ..._pairHorizontal("copy.denominator", "axis.venueLabel"),
    ..._pairHorizontal("records.count", "investigationWindow.label"),
    ..._pairHorizontalChain(["axis.unitLabel", "axis.start", "axis.end"]),
    ...ledgerEdges,
  ];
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

/**
 * Returns symmetric, transitive text-to-text clearance relations for
 * `contact-window-overlap` slots across all record counts and toggles.
 */
export function getContactClearanceRelations(
  input: Readonly<Input>,
  options: ContactClearanceOptions,
): StockTextNeighbors[] {
  return _collectBySlot([
    ..._pairVerticalBands(_getLeftColumnBands(input, options)),
    ..._pairVerticalBands(_getRightColumnBands(input, options)),
    ..._pairVertical("copy.denominator", "axis.start"),
    ..._getHorizontalEdges(input, options.hasLedger),
  ]);
}
