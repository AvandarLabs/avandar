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

const STAFF_ROW_IDS = [
  "staff.cover.label",
  "staff.teacher.label",
  "staff.mentor.label",
] as const;
const SUPPORT_COLUMN_IDS = [
  "session.prompt",
  "session.label",
  "phaseLabels",
] as const;

function _buildLearnerRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const row0Ids = input.learners.slice(0, 3).map((_learner, index) => {
    return `learners.${index}.label`;
  });
  const row1Ids = input.learners.slice(3).map((_learner, index) => {
    return `learners.${index + 3}.label`;
  });
  const classroomAbove = [
    "roomLabels.classroom",
    "staff.cover.label",
    "staff.teacher.label",
  ];
  return [
    ..._buildLearnerRow(row0Ids, classroomAbove, [...row1Ids, "caption"]),
    ..._buildLearnerRow(row1Ids, [...classroomAbove, ...row0Ids], ["caption"]),
  ];
}

function _buildStaffRelations(
  learnerIds: readonly string[],
): StockTextNeighbors[] {
  const staffMap = _getRowNeighborMap(STAFF_ROW_IDS);
  return STAFF_ROW_IDS.map((slotId) => {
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
          ? [...SUPPORT_COLUMN_IDS, "caption"]
          : [...learnerIds, ...SUPPORT_COLUMN_IDS, "caption"],
      ...staffMap.get(slotId),
    };
  });
}

function _buildBoardAndFooterRelations(
  learnerIds: readonly string[],
): StockTextNeighbors[] {
  const supportAbove = ["roomLabels.supportSpace", ...STAFF_ROW_IDS];
  return [
    {
      slotId: "session.prompt",
      above: supportAbove,
      below: ["session.label", "phaseLabels", "caption"],
      left: learnerIds,
    },
    {
      slotId: "session.label",
      above: [...supportAbove, "session.prompt"],
      below: ["phaseLabels", "caption"],
      left: learnerIds,
    },
    {
      slotId: "phaseLabels",
      above: [...supportAbove, "session.prompt", "session.label"],
      below: ["caption"],
      left: learnerIds,
    },
    {
      slotId: "caption",
      above: [
        "roomLabels.classroom",
        "roomLabels.supportSpace",
        ...STAFF_ROW_IDS,
        ...learnerIds,
        ...SUPPORT_COLUMN_IDS,
      ],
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
      below: [
        "staff.cover.label",
        "staff.teacher.label",
        ...learnerIds,
        "caption",
      ],
    },
    {
      slotId: "roomLabels.supportSpace",
      left: ["roomLabels.classroom"],
      below: [
        "staff.teacher.label",
        "staff.mentor.label",
        ...SUPPORT_COLUMN_IDS,
        "caption",
      ],
    },
    ..._buildStaffRelations(learnerIds),
    ..._buildLearnerRelations(input),
    ..._buildBoardAndFooterRelations(learnerIds),
  ];
}
