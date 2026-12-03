import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { SatchelOrderedExpense } from "../SchoolCostSatchelTextGeometry";

type ExpenseIdGroups = {
  labels: readonly string[];
  amounts: readonly string[];
  shares: readonly string[];
  all: readonly string[];
};

function _getMountedExpenseIds(
  ordered: readonly SatchelOrderedExpense[],
  mountedIds: ReadonlySet<string>,
): ExpenseIdGroups {
  const labels = ordered
    .map((item) => {
      return `expenses.${item.originalIndex}.label`;
    })
    .filter((id) => {
      return mountedIds.has(id);
    });
  const amounts = ordered
    .map((item) => {
      return `expenses.${item.originalIndex}.amount`;
    })
    .filter((id) => {
      return mountedIds.has(id);
    });
  const shares = ordered
    .map((item) => {
      return `expenses.${item.originalIndex}.share`;
    })
    .filter((id) => {
      return mountedIds.has(id);
    });
  return { labels, amounts, shares, all: [...labels, ...amounts, ...shares] };
}

function _buildExpenseColumnRelations(
  index: number,
  groups: Readonly<ExpenseIdGroups>,
): StockTextNeighbors[] {
  const labelId = groups.labels[index];
  const amountId = groups.amounts[index];
  const shareId = groups.shares[index];
  const labelRelation: StockTextNeighbors = {
    slotId: labelId,
    above: ["periodLabel", "unitLabel"],
    below: [amountId, ...(shareId ? [shareId] : []), "total", "caption"],
    left: ["sceneLabels.learner", ...groups.labels.slice(0, index)],
    right: groups.labels.slice(index + 1),
  };
  const amountRelation: StockTextNeighbors = {
    slotId: amountId,
    above: ["periodLabel", "unitLabel", labelId],
    below: [...(shareId ? [shareId] : []), "total", "caption"],
    left: ["sceneLabels.learner", ...groups.amounts.slice(0, index)],
    right: groups.amounts.slice(index + 1),
  };
  if (!shareId) {
    return [labelRelation, amountRelation];
  }
  return [
    labelRelation,
    amountRelation,
    {
      slotId: shareId,
      above: ["periodLabel", "unitLabel", labelId, amountId],
      below: ["total", "caption"],
      left: ["sceneLabels.learner", ...groups.shares.slice(0, index)],
      right: groups.shares.slice(index + 1),
    },
  ];
}

function _buildTopRelations(
  expenseIds: readonly string[],
): StockTextNeighbors[] {
  return [
    {
      slotId: "periodLabel",
      below: [
        "sceneLabels.school",
        "unitLabel",
        "sceneLabels.learner",
        ...expenseIds,
        "sceneLabels.total",
        "total",
        "caption",
      ],
    },
    {
      slotId: "sceneLabels.school",
      above: ["periodLabel"],
      right: ["unitLabel"],
      below: ["sceneLabels.learner", "sceneLabels.total", "caption"],
    },
    {
      slotId: "unitLabel",
      above: ["periodLabel"],
      left: ["sceneLabels.school"],
      below: [...expenseIds, "total", "caption"],
    },
    {
      slotId: "sceneLabels.learner",
      above: ["periodLabel", "sceneLabels.school"],
      right: expenseIds,
      below: ["sceneLabels.total", "caption"],
    },
  ];
}

function _buildBottomRelations(
  expenseIds: readonly string[],
): StockTextNeighbors[] {
  return [
    {
      slotId: "sceneLabels.total",
      above: ["periodLabel", "sceneLabels.school", "sceneLabels.learner"],
      right: ["total"],
      below: ["caption"],
    },
    {
      slotId: "total",
      above: ["periodLabel", "unitLabel", ...expenseIds],
      left: ["sceneLabels.total"],
      below: ["caption"],
    },
    {
      slotId: "caption",
      above: [
        "periodLabel",
        "sceneLabels.school",
        "unitLabel",
        "sceneLabels.learner",
        ...expenseIds,
        "sceneLabels.total",
        "total",
      ],
    },
  ];
}

/** Returns symmetric transitive text clearance relations for satchel. */
export function getSatchelClearanceRelations(
  ordered: readonly SatchelOrderedExpense[],
  mountedIds: ReadonlySet<string>,
): StockTextNeighbors[] {
  const groups = _getMountedExpenseIds(ordered, mountedIds);
  const expenseRelations = groups.labels.flatMap((_labelId, index) => {
    return _buildExpenseColumnRelations(index, groups);
  });
  return [
    ..._buildTopRelations(groups.all),
    ...expenseRelations,
    ..._buildBottomRelations(groups.all),
  ];
}
