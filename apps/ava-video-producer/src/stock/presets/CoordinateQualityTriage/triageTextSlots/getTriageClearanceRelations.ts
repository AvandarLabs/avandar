import { getCoordinateTriageGeometryFromInput } from "../getCoordinateTriageGeometryFromInput";
import type { GeospatialTextNeighbors } from "../../geospatial/geospatialTextSlots";
import type { Input } from "../CoordinateQualityTriage.schema";

const STATIC_TRIAGE_RELATIONS: readonly GeospatialTextNeighbors[] = [
  { slotId: "copy.context", below: ["copy.before", "copy.after"] },
  {
    slotId: "copy.before",
    above: ["copy.context"],
    left: ["copy.after"],
    below: ["rows.0.id"],
  },
  {
    slotId: "copy.after",
    above: ["copy.context"],
    right: ["copy.before"],
    below: ["labels.plotted", "outcomes.plotted.count"],
  },
  {
    slotId: "labels.plotted",
    above: ["copy.after"],
    right: ["outcomes.plotted.count"],
  },
  {
    slotId: "outcomes.plotted.count",
    above: ["copy.after"],
    left: ["labels.plotted"],
  },
];

function _rowValueRelations(
  input: Input,
  index: number,
  prefix: string,
): GeospatialTextNeighbors[] {
  return (["latitude", "longitude"] as const).map((field) => {
    return {
      slotId: `${prefix}.${field}`,
      above: [`${prefix}.id`],
      below:
        index === input.rows.length - 1
          ? ["labels.total", ...(field === "longitude" ? ["total"] : [])]
          : [],
      ...(field === "latitude"
        ? { right: [`${prefix}.longitude`] }
        : { left: [`${prefix}.latitude`] }),
    };
  });
}

function _rowRelations(
  input: Input,
  row: Input["rows"][number],
  index: number,
): GeospatialTextNeighbors[] {
  const prefix = `rows.${index}`;
  const isPlotted =
    getCoordinateTriageGeometryFromInput({ input, row, index }).reason ===
    "plotted";
  return [
    {
      slotId: `${prefix}.id`,
      left: [`${prefix}.key`, ...(isPlotted ? [`${prefix}.reference`] : [])],
      below: input.showValues
        ? [`${prefix}.latitude`, `${prefix}.longitude`]
        : [],
    },
    ...(isPlotted
      ? [
          {
            slotId: `${prefix}.reference`,
            right: [`${prefix}.id`],
            left: [`${prefix}.key`],
          },
        ]
      : []),
    ...(input.showValues ? _rowValueRelations(input, index, prefix) : []),
  ];
}

/**
 * Builds the neighbor clearance graph connecting copy, summary counts, totals,
 * and row text slots in the coordinate quality triage scene.
 *
 * Called by `getCoordinateQualityTriageTextSlots` and passed to
 * `withGeospatialTextClearance`.
 */
export function getTriageClearanceRelations(
  input: Input,
): GeospatialTextNeighbors[] {
  const lastRowIndex = input.rows.length - 1;
  return [
    ...STATIC_TRIAGE_RELATIONS,
    {
      slotId: "labels.total",
      right: ["total"],
      above: [
        `rows.${lastRowIndex}.id`,
        ...(input.showValues
          ? [`rows.${lastRowIndex}.latitude`, `rows.${lastRowIndex}.longitude`]
          : []),
      ],
    },
    { slotId: "total", left: ["labels.total"] },
    ...input.rows.flatMap((row, index) => {
      return _rowRelations(input, row, index);
    }),
  ];
}
