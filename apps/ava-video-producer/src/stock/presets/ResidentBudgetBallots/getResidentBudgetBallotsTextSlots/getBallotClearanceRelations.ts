import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ResidentBudgetBallots.schema";

function _getTallyLabelRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const labelIds = [
    ...input.projects.map((_project, index) => {
      return `projects.${index}.label`;
    }),
    "labels.abstained",
  ];
  return labelIds.map((slotId, index) => {
    const totalId =
      index < input.projects.length
        ? `projects.${index}.total`
        : "abstained.total";
    const above = [
      ...(index === labelIds.length - 1 ? ["labels.tally"] : []),
      ...(input.showTotals ? [totalId] : []),
    ];
    return {
      slotId,
      above,
      left: index > 0 ? [labelIds[index - 1]] : [],
      right: index + 1 < labelIds.length ? [labelIds[index + 1]] : [],
      below: ["labels.unit"],
    };
  });
}

function _getTallyTotalRelations(input: Readonly<Input>): StockTextNeighbors[] {
  if (!input.showTotals) {
    return [];
  }
  const totalIds = [
    ...input.projects.map((_project, index) => {
      return `projects.${index}.total`;
    }),
    "abstained.total",
  ];
  return totalIds.map((slotId, index) => {
    const labelId =
      index < input.projects.length
        ? `projects.${index}.label`
        : "labels.abstained";
    return {
      slotId,
      above: index === totalIds.length - 1 ? ["labels.tally"] : [],
      left: index > 0 ? [totalIds[index - 1]] : [],
      right: index + 1 < totalIds.length ? [totalIds[index + 1]] : [],
      below: [labelId],
    };
  });
}

/** Returns symmetric local clearance relations for resident ballot slots. */
export function getBallotClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const tallyBelow = input.showTotals
    ? ["abstained.total", "labels.abstained"]
    : ["labels.abstained"];
  const allTallyLabels = [
    ...input.projects.map((_project, index) => {
      return `projects.${index}.label`;
    }),
    "labels.abstained",
  ];
  return [
    {
      slotId: "labels.example",
      below: ["labels.choices", "labels.box", "labels.tally"],
    },
    {
      slotId: "labels.choices",
      above: ["labels.example"],
      right: ["labels.box"],
    },
    {
      slotId: "labels.box",
      above: ["labels.example"],
      left: ["labels.choices"],
      right: ["labels.tally"],
    },
    {
      slotId: "labels.tally",
      above: ["labels.example"],
      left: ["labels.box"],
      below: tallyBelow,
    },
    {
      slotId: "labels.unit",
      above: allTallyLabels,
      below: ["closingNote"],
    },
    {
      slotId: "closingNote",
      above: ["labels.unit"],
    },
    ..._getTallyLabelRelations(input),
    ..._getTallyTotalRelations(input),
  ];
}
