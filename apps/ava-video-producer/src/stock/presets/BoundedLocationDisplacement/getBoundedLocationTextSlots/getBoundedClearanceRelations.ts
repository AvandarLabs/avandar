import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../BoundedLocationDisplacement.schema";

function _getBoundRowRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const approxIndexes = input.locations.map((_location, index) => {
    return `locations.${index}.approximateIndex`;
  });
  return input.locations.map((_location, index) => {
    return {
      slotId: `locations.${index}.bound`,
      above: [index === 0 ? "labels.bound" : `locations.${index - 1}.bound`],
      below:
        index + 1 < input.locations.length
          ? [`locations.${index + 1}.bound`]
          : undefined,
      right: approxIndexes,
    };
  });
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
    const prev = index > 0 ? index - 1 : undefined;
    const next = index + 1 < input.locations.length ? index + 1 : undefined;
    return [
      {
        slotId: `locations.${index}.approximateIndex`,
        left: leftColumn,
        right: [`locations.${index}.label`],
        above:
          prev !== undefined
            ? [`locations.${prev}.approximateIndex`]
            : undefined,
        below:
          next !== undefined
            ? [`locations.${next}.approximateIndex`]
            : undefined,
      },
      {
        slotId: `locations.${index}.label`,
        left: [`locations.${index}.approximateIndex`],
        right: [`locations.${index}.approximate`],
        above: prev !== undefined ? [`locations.${prev}.label`] : undefined,
        below: next !== undefined ? [`locations.${next}.label`] : undefined,
      },
      {
        slotId: `locations.${index}.approximate`,
        left: [`locations.${index}.label`],
        above:
          prev !== undefined ? [`locations.${prev}.approximate`] : undefined,
        below:
          next !== undefined ? [`locations.${next}.approximate`] : undefined,
      },
    ];
  });
}

/** Declares symmetric text clearance relations for Bounded Location. */
export function getBoundedClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const approxIndexes = input.locations.map((_location, index) => {
    return `locations.${index}.approximateIndex`;
  });
  return [
    {
      slotId: "copy.context",
      below: ["labels.source", "labels.display"],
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
      above: ["labels.source"],
      right: ["copy.after"],
    },
    {
      slotId: "copy.after",
      above: ["labels.display"],
      left: ["copy.before"],
    },
    {
      slotId: "labels.bound",
      below: ["locations.0.bound"],
      right: approxIndexes,
    },
    ..._getBoundRowRelations(input),
    ..._getApproximateRowRelations(input),
  ];
}
