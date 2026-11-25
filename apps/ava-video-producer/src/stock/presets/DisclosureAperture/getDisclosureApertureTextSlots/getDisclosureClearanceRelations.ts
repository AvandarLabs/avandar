import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../DisclosureAperture.schema";
import type { DisclosureCopySchedule } from "../DisclosureApertureTextGeometry";

function _getLegendRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const isLeftToRight = input.direction === "left-to-right";
  const topLeft = isLeftToRight ? "copy.source" : "copy.destination";
  const topRight = isLeftToRight ? "copy.destination" : "copy.source";
  const bottomLeft = isLeftToRight ? "copy.retain" : "copy.share";
  const bottomRight = isLeftToRight ? "copy.share" : "copy.retain";
  return [
    {
      slotId: "copy.boundary",
      below: [topLeft, topRight, bottomLeft, bottomRight, "copy.example"],
    },
    {
      slotId: topLeft,
      above: ["copy.boundary"],
      right: [topRight],
      below: [bottomLeft, "copy.example"],
    },
    {
      slotId: topRight,
      above: ["copy.boundary"],
      left: [topLeft],
      below: [bottomRight, "copy.example"],
    },
    {
      slotId: bottomLeft,
      above: ["copy.boundary", topLeft],
      right: [bottomRight],
      below: ["copy.example"],
    },
    {
      slotId: bottomRight,
      above: ["copy.boundary", topRight],
      left: [bottomLeft],
      below: ["copy.example"],
    },
    {
      slotId: "copy.example",
      above: ["copy.boundary", topLeft, topRight, bottomLeft, bottomRight],
    },
  ];
}

function _getRowRelations(
  prefix: "fields" | "copies",
  fieldIndex: number,
): StockTextNeighbors[] {
  return [
    {
      slotId: `${prefix}.${fieldIndex}.label`,
      below: [`${prefix}.${fieldIndex}.value`],
    },
    {
      slotId: `${prefix}.${fieldIndex}.value`,
      above: [`${prefix}.${fieldIndex}.label`],
    },
  ];
}

/**
 * Builds symmetric transitive clearance relations across legend captions and
 * every original/copied field's label-to-value pair.
 */
export function getDisclosureClearanceRelations(
  input: Readonly<Input>,
  schedule: readonly DisclosureCopySchedule[],
): StockTextNeighbors[] {
  const legendRelations = _getLegendRelations(input);
  if (!input.showValues) {
    return legendRelations;
  }
  const originalRelations = input.fields.flatMap((_field, fieldIndex) => {
    return _getRowRelations("fields", fieldIndex);
  });
  const copyRelations = schedule
    .filter((entry) => {
      return entry.isMountedInLoop;
    })
    .flatMap((entry) => {
      return _getRowRelations("copies", entry.fieldIndex);
    });
  return [...legendRelations, ...originalRelations, ...copyRelations];
}
