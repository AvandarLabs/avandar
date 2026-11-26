import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../TeacherLearningCover.schema";

function _getRowNeighborMap(
  orderedIds: readonly string[],
): ReadonlyMap<string, { left: string[]; right: string[] }> {
  return new Map(
    orderedIds.map((slotId, index) => {
      return [
        slotId,
        {
          left: orderedIds.slice(0, index),
          right: orderedIds.slice(index + 1),
        },
      ];
    }),
  );
}

function _buildLearnerRow(
  rowIds: readonly string[],
  above: readonly string[],
  below: readonly string[],
): StockTextNeighbors[] {
  const rowMap = _getRowNeighborMap(rowIds);
  return rowIds.map((slotId) => {
    return {
      slotId,
      above,
      below,
      right: [
        ...(rowMap.get(slotId)?.right ?? []),
        "session.prompt",
        "session.label",
        "phaseLabels",
      ],
      left: rowMap.get(slotId)?.left ?? [],
    };
  });
}

function _buildLearnerRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const row0Ids = input.learners.slice(0, 3).map((_learner, index) => {
    return `learners.${index}.label`;
  });
  const row1Ids = input.learners.slice(3).map((_learner, index) => {
    return `learners.${index + 3}.label`;
  });
  return [
    ..._buildLearnerRow(
      row0Ids,
      ["staff.cover.label", "staff.teacher.label"],
      [...row1Ids, "caption"],
    ),
    ..._buildLearnerRow(
      row1Ids,
      ["staff.cover.label", "staff.teacher.label", ...row0Ids],
      ["caption"],
    ),
  ];
}

function _buildStaffRelations(
  learnerIds: readonly string[],
): StockTextNeighbors[] {
  const staffRowIds = [
    "staff.cover.label",
    "staff.teacher.label",
    "staff.mentor.label",
  ];
  const staffMap = _getRowNeighborMap(staffRowIds);
  return staffRowIds.map((slotId) => {
    return {
      slotId,
      above:
        slotId === "staff.cover.label"
          ? ["roomLabels.classroom"]
          : slotId === "staff.mentor.label"
            ? ["roomLabels.supportSpace"]
            : ["roomLabels.classroom", "roomLabels.supportSpace"],
      below:
        slotId === "staff.mentor.label"
          ? ["session.prompt"]
          : [...learnerIds, "session.prompt"],
      ...staffMap.get(slotId),
    };
  });
}

function _buildBoardAndFooterRelations(
  learnerIds: readonly string[],
): StockTextNeighbors[] {
  const staffRowIds = [
    "staff.cover.label",
    "staff.teacher.label",
    "staff.mentor.label",
  ];
  return [
    {
      slotId: "session.prompt",
      above: staffRowIds,
      below: ["session.label", "phaseLabels", "caption"],
      left: learnerIds,
    },
    {
      slotId: "session.label",
      above: ["session.prompt"],
      below: ["phaseLabels", "caption"],
      left: learnerIds,
    },
    {
      slotId: "phaseLabels",
      above: ["session.prompt", "session.label"],
      below: ["caption"],
      left: learnerIds,
    },
    {
      slotId: "caption",
      above: [...learnerIds, "session.prompt", "session.label", "phaseLabels"],
    },
  ];
}

/**
 * Declares symmetric transitive horizontal and vertical text-to-text clearance
 * relations across rooms, staff, learners, mentor board, and footer slots.
 */
export function getTeacherLearningCoverClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const learnerIds = input.learners.map((_learner, index) => {
    return `learners.${index}.label`;
  });
  return [
    {
      slotId: "roomLabels.classroom",
      right: ["roomLabels.supportSpace"],
      below: ["staff.cover.label", "staff.teacher.label"],
    },
    {
      slotId: "roomLabels.supportSpace",
      left: ["roomLabels.classroom"],
      below: ["staff.teacher.label", "staff.mentor.label"],
    },
    ..._buildStaffRelations(learnerIds),
    ..._buildLearnerRelations(input),
    ..._buildBoardAndFooterRelations(learnerIds),
  ];
}
