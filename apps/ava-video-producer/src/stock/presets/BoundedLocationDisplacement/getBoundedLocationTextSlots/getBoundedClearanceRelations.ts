import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../BoundedLocationDisplacement.schema";

function _getRowIndices(
  count: number,
  excludeIndex: number,
): {
  above: number[];
  below: number[];
} {
  const all = Array.from({ length: count }, (_unused, index) => {
    return index;
  });
  return {
    above: all.filter((index) => {
      return index < excludeIndex;
    }),
    below: all.filter((index) => {
      return index > excludeIndex;
    }),
  };
}

function _getBoundRowRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const count = input.locations.length;
  const approxIndexes = input.locations.map((_location, index) => {
    return `locations.${index}.approximateIndex`;
  });
  return input.locations.map((_location, index) => {
    const { above, below } = _getRowIndices(count, index);
    return {
      slotId: `locations.${index}.bound`,
      above: [
        "labels.bound",
        ...above.map((other) => {
          return `locations.${other}.bound`;
        }),
      ],
      below:
        below.length > 0
          ? below.map((other) => {
              return `locations.${other}.bound`;
            })
          : undefined,
      right: approxIndexes,
    };
  });
}

function _createOneApproximateRowRelations(
  index: number,
  count: number,
  leftColumn: readonly string[],
): StockTextNeighbors[] {
  const { above, below } = _getRowIndices(count, index);
  const mapIds = (indices: readonly number[], field: string) => {
    return indices.length > 0
      ? indices.map((other) => {
          return `locations.${other}.${field}`;
        })
      : undefined;
  };
  return [
    {
      slotId: `locations.${index}.approximateIndex`,
      left: leftColumn,
      right: [`locations.${index}.label`, `locations.${index}.approximate`],
      above: mapIds(above, "approximateIndex"),
      below: mapIds(below, "approximateIndex"),
    },
    {
      slotId: `locations.${index}.label`,
      left: [`locations.${index}.approximateIndex`],
      right: [`locations.${index}.approximate`],
      above: mapIds(above, "label"),
      below: mapIds(below, "label"),
    },
    {
      slotId: `locations.${index}.approximate`,
      left: [`locations.${index}.label`, `locations.${index}.approximateIndex`],
      above: mapIds(above, "approximate"),
      below: mapIds(below, "approximate"),
    },
  ];
}

function _getApproximateRowRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const leftColumn = [
    "labels.bound",
    ...input.locations.map((_location, index) => {
      return `locations.${index}.bound`;
    }),
  ];
  return input.locations.flatMap((_location, index) => {
    return _createOneApproximateRowRelations(
      index,
      input.locations.length,
      leftColumn,
    );
  });
}

/** Declares symmetric text clearance relations for Bounded Location. */
export function getBoundedClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const approxIndexes = input.locations.map((_location, index) => {
    return `locations.${index}.approximateIndex`;
  });
  const boundRows = input.locations.map((_location, index) => {
    return `locations.${index}.bound`;
  });
  return [
    {
      slotId: "copy.context",
      below: ["labels.source", "labels.display", "copy.before", "copy.after"],
    },
    {
      slotId: "labels.source",
      above: ["copy.context"],
      right: ["labels.display"],
      below: ["copy.before"],
    },
    {
      slotId: "labels.display",
      above: ["copy.context"],
      left: ["labels.source"],
      below: ["copy.after"],
    },
    {
      slotId: "copy.before",
      above: ["labels.source", "copy.context"],
      right: ["copy.after"],
    },
    {
      slotId: "copy.after",
      above: ["labels.display", "copy.context"],
      left: ["copy.before"],
    },
    {
      slotId: "labels.bound",
      below: boundRows,
      right: approxIndexes,
    },
    ..._getBoundRowRelations(input),
    ..._getApproximateRowRelations(input),
  ];
}
