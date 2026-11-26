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

function _getUpperRelations(
  hasTest: boolean,
  stageIds: readonly string[],
  responseIds: readonly string[],
): StockTextNeighbors[] {
  return [
    {
      slotId: "labels.example",
      below: [
        "people.participant",
        "object.label",
        "people.worker",
        ...stageIds,
        ...responseIds,
      ],
    },
    {
      slotId: "people.participant",
      above: ["labels.example"],
      right: ["object.label", "people.worker"],
      below: ["labels.issue", ...responseIds],
    },
    {
      slotId: "object.label",
      above: ["labels.example"],
      left: ["people.participant"],
      right: ["people.worker"],
      below: ["labels.repair", ...responseIds],
    },
    {
      slotId: "people.worker",
      above: ["labels.example"],
      left: ["people.participant", "object.label"],
      below: [...(hasTest ? ["labels.test"] : []), ...responseIds],
    },
  ];
}

function _getStageRelations(
  hasTest: boolean,
  responseIds: readonly string[],
): StockTextNeighbors[] {
  return [
    {
      slotId: "labels.issue",
      above: ["labels.example", "people.participant"],
      right: hasTest ? ["labels.repair", "labels.test"] : ["labels.repair"],
      below: responseIds,
    },
    {
      slotId: "labels.repair",
      above: ["labels.example", "object.label"],
      left: ["labels.issue"],
      right: hasTest ? ["labels.test"] : undefined,
      below: responseIds,
    },
    ...(hasTest
      ? [
          {
            slotId: "labels.test",
            above: ["labels.example", "people.worker"],
            left: ["labels.issue", "labels.repair"],
            below: responseIds,
          },
        ]
      : []),
  ];
}

/**
 * Declares symmetric, transitive text-to-text clearance relations among all
 * coexisting `grievance-remedy-retest` slots across empty or whitespace peers.
 */
export function getGrievanceClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const hasTest = input.testResults.after !== "not-tested";
  const stageIds = hasTest
    ? ["labels.issue", "labels.repair", "labels.test"]
    : ["labels.issue", "labels.repair"];
  const responseIds = _getResponseSlotIds(input);
  const responseAbove = [
    "labels.example",
    "people.participant",
    "object.label",
    "people.worker",
    ...stageIds,
  ];
  return [
    ..._getUpperRelations(hasTest, stageIds, responseIds),
    ..._getStageRelations(hasTest, responseIds),
    ...responseIds.map((slotId) => {
      return { slotId, above: responseAbove };
    }),
  ];
}
