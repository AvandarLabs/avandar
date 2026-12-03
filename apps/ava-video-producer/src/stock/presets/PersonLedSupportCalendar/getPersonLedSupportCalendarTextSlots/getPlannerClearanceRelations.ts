import { propEq } from "@avandar/utils";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../PersonLedSupportCalendar.schema";

type PlannerClearanceOptions = {
  input: Input;
  coexistsProposalAndAgreement: boolean;
};

type PlannerRelationIds = {
  dayIds: readonly string[];
  bandIds: readonly string[];
  proposalId: string | undefined;
  coexistsProposalAndAgreement: boolean;
};

function _getDayRelations(
  ids: Readonly<PlannerRelationIds>,
): StockTextNeighbors[] {
  const { dayIds, proposalId } = ids;
  const belowDays = [
    ...(proposalId ? [proposalId] : []),
    "copy.goal",
    "copy.agreement",
    "copy.example",
  ];
  return dayIds.map((slotId, index) => {
    return {
      slotId,
      above: ["people.participant", "people.worker"],
      left: dayIds.slice(0, index),
      right: dayIds.slice(index + 1),
      below: belowDays,
    };
  });
}

function _getBandRelations(bandIds: readonly string[]): StockTextNeighbors[] {
  return bandIds.map((slotId, index) => {
    return {
      slotId,
      above: ["people.participant", ...bandIds.slice(0, index)],
      below: [...bandIds.slice(index + 1), "copy.goal", "copy.example"],
    };
  });
}

function _getProposalRelations(
  ids: Readonly<PlannerRelationIds>,
): StockTextNeighbors[] {
  if (!ids.proposalId) {
    return [];
  }
  return [
    {
      slotId: ids.proposalId,
      above: ["people.participant", "people.worker", ...ids.dayIds],
      below: [
        "copy.goal",
        ...(ids.coexistsProposalAndAgreement ? ["copy.agreement"] : []),
        "copy.example",
      ],
    },
  ];
}

function _getFooterRelations(
  ids: Readonly<PlannerRelationIds>,
): StockTextNeighbors[] {
  const { dayIds, bandIds, proposalId, coexistsProposalAndAgreement } = ids;
  const proposal = proposalId ? [proposalId] : [];
  const proposalForAgreement = coexistsProposalAndAgreement ? proposal : [];
  return [
    ..._getProposalRelations(ids),
    {
      slotId: "copy.goal",
      above: ["people.participant", ...dayIds, ...bandIds, ...proposal],
      right: ["copy.agreement"],
      below: ["copy.example"],
    },
    {
      slotId: "copy.agreement",
      above: ["people.worker", ...dayIds, ...proposalForAgreement],
      left: ["copy.goal"],
      below: ["copy.example"],
    },
    {
      slotId: "copy.example",
      above: [
        "people.participant",
        "people.worker",
        ...dayIds,
        ...bandIds,
        ...proposal,
        "copy.goal",
        "copy.agreement",
      ],
    },
  ];
}

/** Declares symmetric transitive text-to-text clearance for planner labels. */
export function getPlannerClearanceRelations(
  options: Readonly<PlannerClearanceOptions>,
): StockTextNeighbors[] {
  const { input, coexistsProposalAndAgreement } = options;
  const dayIds = input.days.map((_day, index) => {
    return `days.${index}.label`;
  });
  const bandIds = input.timeBands.map((_band, index) => {
    return `timeBands.${index}.label`;
  });
  const supportIndex = input.commitments.findIndex(propEq("kind", "support"));
  const proposalId =
    supportIndex >= 0 ? `commitments.${supportIndex}.proposalLabel` : undefined;
  const proposal = proposalId ? [proposalId] : [];
  const ids: PlannerRelationIds = {
    dayIds,
    bandIds,
    proposalId,
    coexistsProposalAndAgreement,
  };
  return [
    {
      slotId: "people.participant",
      right: ["people.worker"],
      below: [...dayIds, ...bandIds, ...proposal, "copy.goal", "copy.example"],
    },
    {
      slotId: "people.worker",
      left: ["people.participant"],
      below: [...dayIds, ...proposal, "copy.agreement", "copy.example"],
    },
    ..._getDayRelations(ids),
    ..._getBandRelations(bandIds),
    ..._getFooterRelations(ids),
  ];
}
