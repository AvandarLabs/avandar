import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ClusterEpicurveLink.schema";

type MutableRelation = {
  above: Set<string>;
  below: Set<string>;
  left: Set<string>;
  right: Set<string>;
};

function _addHorizontal(
  relations: Map<string, MutableRelation>,
  leftId: string,
  rightId: string,
): void {
  relations.get(leftId)?.right.add(rightId);
  relations.get(rightId)?.left.add(leftId);
}

function _addVertical(
  relations: Map<string, MutableRelation>,
  upperId: string,
  lowerId: string,
): void {
  relations.get(upperId)?.below.add(lowerId);
  relations.get(lowerId)?.above.add(upperId);
}

function _linkOrderedRow(
  relations: Map<string, MutableRelation>,
  ids: readonly string[],
): void {
  ids.forEach((slotId, index) => {
    ids.slice(index + 1).forEach((rightId) => {
      _addHorizontal(relations, slotId, rightId);
    });
  });
}

function _linkHeaderAndFooter(relations: Map<string, MutableRelation>): void {
  const headerIds = [
    "copy.map",
    "copy.curve",
    "copy.unknownMarker",
    "copy.unknown",
  ];
  headerIds.forEach((slotId) => {
    _addVertical(relations, "copy.context", slotId);
  });
  _linkOrderedRow(relations, headerIds);
  _linkOrderedRow(relations, ["copy.selected", "copy.total", "copy.unit"]);
  _addHorizontal(relations, "counts.selected", "counts.total");
  _addVertical(relations, "copy.selected", "counts.selected");
  _addVertical(relations, "copy.total", "counts.total");
}

function _linkBinsAndAxis(
  relations: Map<string, MutableRelation>,
  binCount: number,
): void {
  const axisIds = Array.from({ length: binCount + 1 }, (_unused, index) => {
    return `histogram.bins.${index}.axis`;
  });
  _linkOrderedRow(relations, axisIds);
  const row0 = Array.from(
    { length: Math.min(3, binCount) },
    (_unused, index) => {
      return [`timeBins.${index}.number`, `timeBins.${index}.label`];
    },
  ).flat();
  const row1 = Array.from(
    { length: Math.max(0, binCount - 3) },
    (_unused, offset) => {
      const index = offset + 3;
      return [`timeBins.${index}.number`, `timeBins.${index}.label`];
    },
  ).flat();
  _linkOrderedRow(relations, row0);
  _linkOrderedRow(relations, row1);
  const footerTargets = [
    "copy.selected",
    "copy.total",
    "counts.selected",
    "counts.total",
  ];
  axisIds.forEach((axisId) => {
    [...row0, ...row1, ...footerTargets].forEach((lowerId) => {
      _addVertical(relations, axisId, lowerId);
    });
  });
  row0.forEach((upperId) => {
    [...row1, ...footerTargets].forEach((lowerId) => {
      _addVertical(relations, upperId, lowerId);
    });
  });
  row1.forEach((upperId) => {
    footerTargets.forEach((lowerId) => {
      _addVertical(relations, upperId, lowerId);
    });
  });
}

function _linkCaseRows(
  relations: Map<string, MutableRelation>,
  caseCount: number,
): void {
  const caseLabelIds = Array.from({ length: caseCount }, (_unused, index) => {
    return `cases.${index}.label`;
  });
  const lowerRight = [...caseLabelIds, "copy.unit"];
  lowerRight.forEach((lowerId) => {
    _addVertical(relations, "copy.context", lowerId);
    _addVertical(relations, "copy.unknownMarker", lowerId);
    _addVertical(relations, "copy.unknown", lowerId);
  });
  caseLabelIds.forEach((upperId, index) => {
    [...caseLabelIds.slice(index + 1), "copy.unit"].forEach((lowerId) => {
      _addVertical(relations, upperId, lowerId);
    });
  });
}

function _collectClusterSlotIds(input: Readonly<Input>): string[] {
  return [
    "copy.context",
    "copy.map",
    "copy.curve",
    "copy.unknownMarker",
    "copy.unknown",
    ...input.cases.map((_item, index) => {
      return `cases.${index}.label`;
    }),
    ...Array.from({ length: input.timeBins.length + 1 }, (_unused, index) => {
      return `histogram.bins.${index}.axis`;
    }),
    ...input.timeBins.flatMap((_bin, index) => {
      return [`timeBins.${index}.number`, `timeBins.${index}.label`];
    }),
    "copy.selected",
    "copy.total",
    "copy.unit",
    "counts.selected",
    "counts.total",
  ];
}

/**
 * Returns symmetric transitive text-to-text clearance relations for every
 * non-contained label and axis slot in `cluster-epicurve-link`.
 */
export function getClusterClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const ids = _collectClusterSlotIds(input);
  const relations = new Map<string, MutableRelation>(
    ids.map((slotId) => {
      return [
        slotId,
        {
          above: new Set(),
          below: new Set(),
          left: new Set(),
          right: new Set(),
        },
      ];
    }),
  );
  _linkHeaderAndFooter(relations);
  _linkBinsAndAxis(relations, input.timeBins.length);
  _linkCaseRows(relations, input.cases.length);
  return ids.map((slotId) => {
    const entry = relations.get(slotId);
    return {
      slotId,
      ...(entry && entry.above.size ? { above: [...entry.above] } : {}),
      ...(entry && entry.below.size ? { below: [...entry.below] } : {}),
      ...(entry && entry.left.size ? { left: [...entry.left] } : {}),
      ...(entry && entry.right.size ? { right: [...entry.right] } : {}),
    };
  });
}
