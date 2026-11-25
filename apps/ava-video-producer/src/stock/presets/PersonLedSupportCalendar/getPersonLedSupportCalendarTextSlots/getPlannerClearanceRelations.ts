import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../PersonLedSupportCalendar.schema";

function _getDayRelations(dayCount: number): StockTextNeighbors[] {
  const dayIds = Array.from({ length: dayCount }, (_unused, index) => {
    return `days.${index}.label`;
  });
  return dayIds.map((slotId, index) => {
    return {
      slotId,
      above: ["people.participant", "people.worker"],
      left: dayIds.slice(0, index),
      right: dayIds.slice(index + 1),
    };
  });
}

function _getBandRelations(bandCount: number): StockTextNeighbors[] {
  const bandIds = Array.from({ length: bandCount }, (_unused, index) => {
    return `timeBands.${index}.label`;
  });
  return bandIds.map((slotId, index) => {
    return {
      slotId,
      above: ["people.participant", ...bandIds.slice(0, index)],
      below: [...bandIds.slice(index + 1), "copy.goal", "copy.example"],
    };
  });
}

function _getFooterRelations(
  bandIds: readonly string[],
  proposalId: string | undefined,
): StockTextNeighbors[] {
  const aboveGoal = [...bandIds, ...(proposalId ? [proposalId] : [])];
  return [
    ...(proposalId
      ? [{ slotId: proposalId, below: ["copy.goal", "copy.example"] }]
      : []),
    {
      slotId: "copy.goal",
      above: aboveGoal,
      right: ["copy.agreement"],
      below: ["copy.example"],
    },
    {
      slotId: "copy.agreement",
      left: ["copy.goal"],
      below: ["copy.example"],
    },
    {
      slotId: "copy.example",
      above: [...aboveGoal, "copy.goal", "copy.agreement"],
    },
  ];
}

/** Declares symmetric transitive text-to-text clearance for planner labels. */
export function getPlannerClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const dayIds = input.days.map((_day, index) => {
    return `days.${index}.label`;
  });
  const bandIds = input.timeBands.map((_band, index) => {
    return `timeBands.${index}.label`;
  });
  const supportIndex = input.commitments.findIndex((item) => {
    return item.kind === "support";
  });
  const proposalId =
    supportIndex >= 0 ? `commitments.${supportIndex}.proposalLabel` : undefined;
  return [
    {
      slotId: "people.participant",
      right: ["people.worker"],
      below: [...dayIds, ...bandIds],
    },
    {
      slotId: "people.worker",
      left: ["people.participant"],
      below: dayIds,
    },
    ..._getDayRelations(input.days.length),
    ..._getBandRelations(input.timeBands.length),
    ..._getFooterRelations(bandIds, proposalId),
  ];
}
