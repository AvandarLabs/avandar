import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../PooledDonorAllocation.schema";

function _getDonorRelations(count: number): StockTextNeighbors[] {
  const ids = Array.from({ length: count }, (_unused, index) => {
    return `contributions.${index}.donorLabel`;
  });
  return ids.map((slotId, index) => {
    return {
      slotId,
      above: ["scenarioCaption"],
      left: ids.slice(0, index),
      right: ids.slice(index + 1),
      below: ["labels.pool"],
    };
  });
}

function _getRequestRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const labelIds = input.requests.map((_request, index) => {
    return `requests.${index}.label`;
  });
  const labelRelations = labelIds.map((slotId, index) => {
    return {
      slotId,
      left: labelIds.slice(0, index),
      right: labelIds.slice(index + 1),
      below: ["labels.unit", "labels.allocated"],
    };
  });
  const envelopeReadouts: StockTextNeighbors[] = input.showAllocationTotals
    ? input.requests.flatMap((_request, index) => {
        const ordinalId = `requests.${index}.ordinal`;
        const totalId = `requests.${index}.allocatedCredits`;
        return [
          { slotId: ordinalId, right: [totalId] },
          { slotId: totalId, left: [ordinalId] },
        ];
      })
    : [];
  return [...labelRelations, ...envelopeReadouts];
}

function _getFooterRelations(
  requestIds: readonly string[],
): StockTextNeighbors[] {
  return [
    {
      slotId: "labels.unit",
      above: requestIds,
      right: ["labels.allocated"],
      below: ["labels.coordinator", "labels.earmarked"],
    },
    {
      slotId: "labels.allocated",
      above: requestIds,
      left: ["labels.unit"],
      below: ["labels.earmarked", "labels.flexible"],
    },
    {
      slotId: "labels.coordinator",
      above: ["labels.unit"],
      right: ["labels.earmarked", "labels.flexible"],
    },
    {
      slotId: "labels.earmarked",
      above: ["labels.unit", "labels.allocated"],
      left: ["labels.coordinator"],
      right: ["labels.flexible"],
    },
    {
      slotId: "labels.flexible",
      above: ["labels.allocated"],
      left: ["labels.coordinator", "labels.earmarked"],
    },
  ];
}

/** Declares symmetric text-to-text clearance for allocation labels. */
export function getAllocationClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const donorIds = input.contributions.map((_donor, index) => {
    return `contributions.${index}.donorLabel`;
  });
  const requestIds = input.requests.map((_request, index) => {
    return `requests.${index}.label`;
  });
  return [
    { slotId: "scenarioCaption", below: donorIds },
    ..._getDonorRelations(input.contributions.length),
    {
      slotId: "labels.pool",
      above: donorIds,
      below: [
        "labels.remaining",
        ...(input.showAllocationTotals ? ["pool.remaining"] : []),
      ],
    },
    {
      slotId: "labels.remaining",
      above: ["labels.pool"],
      right: input.showAllocationTotals ? ["pool.remaining"] : [],
      below: requestIds,
    },
    ...(input.showAllocationTotals
      ? [
          {
            slotId: "pool.remaining",
            above: ["labels.pool"],
            left: ["labels.remaining"],
            below: requestIds,
          },
        ]
      : []),
    ..._getRequestRelations(input),
    ..._getFooterRelations(requestIds),
  ];
}
