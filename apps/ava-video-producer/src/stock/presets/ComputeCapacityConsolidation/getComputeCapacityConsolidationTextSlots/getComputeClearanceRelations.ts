import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ComputeCapacityConsolidation.schema";

type RelationEdge = Readonly<{
  from: string;
  to: string;
  direction: "above" | "below" | "left" | "right";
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

function _getHeaderEdges(hasAction: boolean): RelationEdge[] {
  const base: RelationEdge[] = [
    ..._pairHorizontal("windowLabel", "copy.before"),
    ..._pairHorizontal("windowLabel", "copy.after"),
    ..._pairVertical("windowLabel", "decision.actorLabel"),
  ];
  if (!hasAction) {
    return base;
  }
  return [
    ...base,
    ..._pairHorizontal("decision.actorLabel", "decision.actionLabel"),
    ..._pairVertical("copy.before", "decision.actionLabel"),
    ..._pairVertical("copy.after", "decision.actionLabel"),
  ];
}

function _getHostEdges(
  input: Readonly<Input>,
  emptyIndices: readonly number[],
): RelationEdge[] {
  const hostCount = input.hosts.length;
  return input.hosts.flatMap((_host, index) => {
    const isEmpty = emptyIndices.includes(index);
    const right =
      index + 1 < hostCount
        ? [
            ..._pairHorizontal(
              `hosts.${index}.label`,
              `hosts.${index + 1}.label`,
            ),
            ..._pairHorizontal(
              `hosts.${index}.capacity`,
              `hosts.${index + 1}.capacity`,
            ),
          ]
        : [];
    const empty = isEmpty
      ? _pairVertical(`hosts.${index}.emptyState`, `hosts.${index}.capacity`)
      : [];
    const toLegend =
      index < input.jobs.length
        ? _pairVertical(`hosts.${index}.label`, `jobs.${index}.label`)
        : [];
    return [
      ..._pairVertical(`hosts.${index}.capacity`, `hosts.${index}.label`),
      ...right,
      ...empty,
      ...toLegend,
    ];
  });
}

function _getJobLegendEdges(input: Readonly<Input>): RelationEdge[] {
  const jobCount = input.jobs.length;
  return input.jobs.flatMap((_job, index) => {
    const right =
      index % 4 < 3 && index + 1 < jobCount
        ? _pairHorizontal(`jobs.${index}.label`, `jobs.${index + 1}.label`)
        : [];
    const below =
      index + 4 < jobCount
        ? _pairVertical(`jobs.${index}.label`, `jobs.${index + 4}.label`)
        : [];
    return [...right, ...below];
  });
}

function _getSummaryEdges(
  input: Readonly<Input>,
  hasSummary: boolean,
): RelationEdge[] {
  const jobCount = input.jobs.length;
  const lastRowStart = Math.floor((jobCount - 1) / 4) * 4;
  const bottomJobs = Array.from({ length: jobCount }, (_unused, index) => {
    return index;
  }).filter((index) => {
    return index >= lastRowStart;
  });
  const toWork = bottomJobs
    .filter((index) => {
      return index % 4 < 2;
    })
    .flatMap((index) => {
      return _pairVertical(`jobs.${index}.label`, "summary.work");
    });
  const toOccupied = hasSummary
    ? bottomJobs
        .filter((index) => {
          return index % 4 >= 2;
        })
        .flatMap((index) => {
          return _pairVertical(`jobs.${index}.label`, "summary.occupied");
        })
    : [];
  return [
    ...toWork,
    ...toOccupied,
    ..._pairVertical("summary.work", "copy.disclaimer"),
    ...(hasSummary
      ? [
          ..._pairHorizontal("summary.work", "summary.occupied"),
          ..._pairVertical("summary.occupied", "copy.disclaimer"),
        ]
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

/** Builds symmetric text-to-text clearance relations for compute slots. */
export function getComputeClearanceRelations(
  input: Readonly<Input>,
  options: Readonly<{
    hasAction: boolean;
    hasSummary: boolean;
    emptyIndices: readonly number[];
  }>,
): StockTextNeighbors[] {
  return _collectBySlot([
    ..._getHeaderEdges(options.hasAction),
    ..._getHostEdges(input, options.emptyIndices),
    ..._getJobLegendEdges(input),
    ..._getSummaryEdges(input, options.hasSummary),
  ]);
}
