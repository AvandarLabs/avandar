import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../LocationUncertaintyBoundary.schema";

function _getHeaderRelations(lastDistrictIndex: number): StockTextNeighbors[] {
  return [
    { slotId: "copy.context", below: ["copy.nominal", "copy.possible"] },
    {
      slotId: "copy.nominal",
      above: ["copy.context"],
      right: ["copy.possible"],
    },
    {
      slotId: "copy.possible",
      above: ["copy.context"],
      left: ["copy.nominal"],
      below: ["districts.0.index", "districts.0.label"],
    },
    {
      slotId: "copy.unit",
      above: [
        `districts.${lastDistrictIndex}.index`,
        `districts.${lastDistrictIndex}.label`,
      ],
      below: [
        "assignments.0.rowIndex",
        "assignments.0.label",
        "assignments.0.district",
      ],
    },
  ];
}

function _getSummaryRelations(lastRowIndex: number): StockTextNeighbors[] {
  return [
    {
      slotId: "copy.definite",
      right: ["copy.unresolved", "copy.total"],
      below: ["summary.definite"],
    },
    {
      slotId: "summary.definite",
      above: ["copy.definite"],
      right: ["summary.unresolved", "summary.total"],
    },
    {
      slotId: "copy.unresolved",
      above: [
        `locations.${lastRowIndex}.pinIndex`,
        `assignments.${lastRowIndex}.rowIndex`,
        `assignments.${lastRowIndex}.label`,
      ],
      left: ["copy.definite"],
      right: ["copy.total"],
      below: ["summary.unresolved"],
    },
    {
      slotId: "summary.unresolved",
      above: ["copy.unresolved"],
      left: ["summary.definite"],
      right: ["summary.total"],
    },
    {
      slotId: "copy.total",
      above: [
        `assignments.${lastRowIndex}.label`,
        `assignments.${lastRowIndex}.district`,
      ],
      left: ["copy.definite", "copy.unresolved"],
      below: ["summary.total"],
    },
    {
      slotId: "summary.total",
      above: ["copy.total"],
      left: ["summary.definite", "summary.unresolved"],
    },
  ];
}

function _getDistrictRelations(count: number): StockTextNeighbors[] {
  return Array.from({ length: count }, (_unused, index) => {
    const above =
      index === 0
        ? ["copy.possible"]
        : [`districts.${index - 1}.index`, `districts.${index - 1}.label`];
    const below =
      index === count - 1
        ? ["copy.unit"]
        : [`districts.${index + 1}.index`, `districts.${index + 1}.label`];
    return [
      {
        slotId: `districts.${index}.index`,
        above,
        right: [`districts.${index}.label`],
        below,
      },
      {
        slotId: `districts.${index}.label`,
        above,
        left: [`districts.${index}.index`],
        below,
      },
    ];
  }).flat();
}

function _getRowSlotIds(index: number): string[] {
  return [
    `assignments.${index}.rowIndex`,
    `assignments.${index}.label`,
    `assignments.${index}.district`,
  ];
}

function _getOneRowRelations(
  index: number,
  count: number,
): StockTextNeighbors[] {
  const rowAbove = index === 0 ? ["copy.unit"] : _getRowSlotIds(index - 1);
  const rowBelow =
    index < count - 1
      ? _getRowSlotIds(index + 1)
      : ["copy.unresolved", "copy.total"];
  const pinId = `locations.${index}.pinIndex`;
  const [rowIndexId, labelId, districtId] = _getRowSlotIds(index);
  return [
    {
      slotId: pinId,
      above: index > 0 ? [`locations.${index - 1}.pinIndex`] : undefined,
      right: [rowIndexId, labelId, districtId],
      below:
        index < count - 1
          ? [`locations.${index + 1}.pinIndex`]
          : ["copy.unresolved"],
    },
    {
      slotId: rowIndexId,
      above: rowAbove,
      left: [pinId],
      right: [labelId, districtId],
      below: rowBelow,
    },
    {
      slotId: labelId,
      above: rowAbove,
      left: [pinId, rowIndexId],
      right: [districtId],
      below: rowBelow,
    },
    {
      slotId: districtId,
      above: rowAbove,
      left: [pinId, rowIndexId, labelId],
      below: rowBelow,
    },
  ];
}

/**
 * Declares symmetric, transitive text-to-text clearance relations across all
 * `location-uncertainty-boundary` slots.
 */
export function getLocationClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const rowRelations = input.locations.flatMap((_location, index) => {
    return _getOneRowRelations(index, input.locations.length);
  });
  return [
    ..._getHeaderRelations(input.districts.length - 1),
    ..._getSummaryRelations(input.locations.length - 1),
    ..._getDistrictRelations(input.districts.length),
    ...rowRelations,
  ];
}
