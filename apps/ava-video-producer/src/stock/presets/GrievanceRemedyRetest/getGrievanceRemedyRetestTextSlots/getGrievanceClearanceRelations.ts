import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../GrievanceRemedyRetest.schema";

function _getResponseSlotIds(input: Readonly<Input>): string[] {
  if (input.participantResponse === "accepted") {
    return ["labels.pending", "labels.accepted"];
  }
  if (input.participantResponse === "not-accepted") {
    return ["labels.pending", "labels.notAccepted"];
  }
  return ["labels.pending"];
}

function _getUpperRelations(hasTest: boolean): StockTextNeighbors[] {
  return [
    {
      slotId: "labels.example",
      below: ["people.participant", "object.label", "people.worker"],
    },
    {
      slotId: "people.participant",
      above: ["labels.example"],
      right: ["object.label", "people.worker"],
      below: ["labels.issue"],
    },
    {
      slotId: "object.label",
      above: ["labels.example"],
      left: ["people.participant"],
      right: ["people.worker"],
      below: ["labels.repair"],
    },
    {
      slotId: "people.worker",
      above: ["labels.example"],
      left: ["people.participant", "object.label"],
      below: hasTest ? ["labels.test"] : undefined,
    },
  ];
}

/**
 * Declares symmetric, transitive text-to-text clearance relations among all
 * coexisting `grievance-remedy-retest` slots.
 */
export function getGrievanceClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const hasTest = input.testResults.after !== "not-tested";
  const stageIds = hasTest
    ? ["labels.issue", "labels.repair", "labels.test"]
    : ["labels.issue", "labels.repair"];
  const responseIds = _getResponseSlotIds(input);
  return [
    ..._getUpperRelations(hasTest),
    {
      slotId: "labels.issue",
      above: ["people.participant"],
      right: hasTest ? ["labels.repair", "labels.test"] : ["labels.repair"],
      below: responseIds,
    },
    {
      slotId: "labels.repair",
      above: ["object.label"],
      left: ["labels.issue"],
      right: hasTest ? ["labels.test"] : undefined,
      below: responseIds,
    },
    ...(hasTest
      ? [
          {
            slotId: "labels.test",
            above: ["people.worker"],
            left: ["labels.issue", "labels.repair"],
            below: responseIds,
          },
        ]
      : []),
    ...responseIds.map((slotId) => {
      return { slotId, above: stageIds };
    }),
  ];
}
