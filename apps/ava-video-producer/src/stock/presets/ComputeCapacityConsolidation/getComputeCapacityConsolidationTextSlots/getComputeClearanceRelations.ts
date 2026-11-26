import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ComputeCapacityConsolidation.schema";

type RelationEdge = Readonly<{
  from: string;
  to: string;
  direction: "above" | "below" | "left" | "right";
}>;

type ComputeClearanceOptions = Readonly<{
  hasAction: boolean;
  hasSummary: boolean;
  emptyIndexSet: ReadonlySet<number>;
}>;

function _pairVertical(top: string, bottom: string): RelationEdge[] {
  return [
    { from: top, to: bottom, direction: "below" },
    { from: bottom, to: top, direction: "above" },
  ];
}

function _pairHorizontal(left: string, right: string): RelationEdge[] {
  return [
    { from: left, to: right, direction: "right" },
    { from: right, to: left, direction: "left" },
  ];
}

function _pairVerticalChain(ids: readonly string[]): RelationEdge[] {
  return ids.flatMap((topId, topIndex) => {
    return ids.slice(topIndex + 1).flatMap((bottomId) => {
      return _pairVertical(topId, bottomId);
    });
  });
}

function _pairHorizontalChain(ids: readonly string[]): RelationEdge[] {
  return ids.flatMap((leftId, leftIndex) => {
    return ids.slice(leftIndex + 1).flatMap((rightId) => {
      return _pairHorizontal(leftId, rightId);
    });
  });
}

function _getColumnChain(
  input: Readonly<Input>,
  column: number,
  options: ComputeClearanceOptions,
  topHeaderId: string,
): string[] {
  const isLeft = column < 2;
  const subHeader = isLeft
    ? ["decision.actorLabel"]
    : options.hasAction
      ? ["decision.actionLabel"]
      : [];
  const hostIds =
    column < input.hosts.length
      ? [
          ...(options.emptyIndexSet.has(column)
            ? [`hosts.${column}.emptyState`]
            : []),
          `hosts.${column}.capacity`,
          `hosts.${column}.label`,
        ]
      : [];
  const jobIds = [column, column + 4]
    .filter((jobIndex) => {
      return jobIndex < input.jobs.length;
    })
    .map((jobIndex) => {
      return `jobs.${jobIndex}.label`;
    });
  const summaryId = isLeft
    ? ["summary.work"]
    : options.hasSummary
      ? ["summary.occupied"]
      : [];
  return [
    topHeaderId,
    ...subHeader,
    ...hostIds,
    ...jobIds,
    ...summaryId,
    "copy.disclaimer",
  ];
}

function _getVerticalColumnEdges(
  input: Readonly<Input>,
  options: ComputeClearanceOptions,
): RelationEdge[] {
  const columnCount = Math.max(
    3,
    input.hosts.length,
    Math.min(4, input.jobs.length),
  );
  return Array.from({ length: columnCount }, (_unused, column) => {
    return column;
  }).flatMap((column) => {
    if (column < 2) {
      return _pairVerticalChain(
        _getColumnChain(input, column, options, "windowLabel"),
      );
    }
    return [
      ..._pairVerticalChain(
        _getColumnChain(input, column, options, "copy.before"),
      ),
      ..._pairVerticalChain(
        _getColumnChain(input, column, options, "copy.after"),
      ),
    ];
  });
}

function _getJobRowIds(jobCount: number, row: number): string[] {
  return [0, 1, 2, 3]
    .map((offset) => {
      return row * 4 + offset;
    })
    .filter((index) => {
      return index < jobCount;
    })
    .map((index) => {
      return `jobs.${index}.label`;
    });
}

function _getHorizontalRowEdges(
  input: Readonly<Input>,
  options: ComputeClearanceOptions,
): RelationEdge[] {
  const hostIndices = input.hosts.map((_host, index) => {
    return index;
  });
  const emptyRow = hostIndices
    .filter((index) => {
      return options.emptyIndexSet.has(index);
    })
    .map((index) => {
      return `hosts.${index}.emptyState`;
    });
  return [
    ..._pairHorizontal("windowLabel", "copy.before"),
    ..._pairHorizontal("windowLabel", "copy.after"),
    ...(options.hasAction
      ? _pairHorizontal("decision.actorLabel", "decision.actionLabel")
      : []),
    ..._pairHorizontalChain(emptyRow),
    ..._pairHorizontalChain(
      hostIndices.map((index) => {
        return `hosts.${index}.capacity`;
      }),
    ),
    ..._pairHorizontalChain(
      hostIndices.map((index) => {
        return `hosts.${index}.label`;
      }),
    ),
    ..._pairHorizontalChain(_getJobRowIds(input.jobs.length, 0)),
    ..._pairHorizontalChain(_getJobRowIds(input.jobs.length, 1)),
    ...(options.hasSummary
      ? _pairHorizontal("summary.work", "summary.occupied")
      : []),
  ];
}

function _collectBySlot(edges: readonly RelationEdge[]): StockTextNeighbors[] {
  const slotIds = [
    ...new Set(
      edges.map((edge) => {
        return edge.from;
      }),
    ),
  ];
  return slotIds.map((slotId) => {
    const matching = edges.filter((edge) => {
      return edge.from === slotId;
    });
    const pick = (direction: RelationEdge["direction"]) => {
      const targets = [
        ...new Set(
          matching
            .filter((edge) => {
              return edge.direction === direction;
            })
            .map((edge) => {
              return edge.to;
            }),
        ),
      ];
      return targets.length > 0 ? targets : undefined;
    };
    return {
      slotId,
      above: pick("above"),
      below: pick("below"),
      left: pick("left"),
      right: pick("right"),
    };
  });
}

/**
 * Returns symmetric, transitive text-to-text clearance relations for
 * `compute-capacity-consolidation` slots across all host and job counts.
 */
export function getComputeClearanceRelations(
  input: Readonly<Input>,
  options: ComputeClearanceOptions,
): StockTextNeighbors[] {
  return _collectBySlot([
    ..._getVerticalColumnEdges(input, options),
    ..._getHorizontalRowEdges(input, options),
  ]);
}
