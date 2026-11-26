import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../SharedExperimentPredictions.schema";

function _getLaneIds(input: Readonly<Input>, index: number): string[] {
  return [
    `learners.${index}.label`,
    `learners.${index}.index`,
    ...(input.showPredictionValues ? [`learners.${index}.value`] : []),
    ...(input.showDistanceDifferences ? [`learners.${index}.difference`] : []),
  ];
}

function _buildLaneMetricRelations(
  input: Readonly<Input>,
  index: number,
  aboveLanes: readonly string[],
  belowLanes: readonly string[],
): StockTextNeighbors[] {
  const labelId = `learners.${index}.label`;
  const indexId = `learners.${index}.index`;
  const valueId = `learners.${index}.value`;
  const diffId = `learners.${index}.difference`;
  const valueIds = input.showPredictionValues ? [valueId] : [];
  const diffIds = input.showDistanceDifferences ? [diffId] : [];
  return [
    ...(input.showPredictionValues
      ? [
          {
            slotId: valueId,
            above: aboveLanes,
            below: [...diffIds, ...belowLanes],
            left: [labelId, indexId],
          },
        ]
      : []),
    ...(input.showDistanceDifferences
      ? [
          {
            slotId: diffId,
            above: [...aboveLanes, indexId, ...valueIds],
            below: belowLanes,
            left: [labelId],
          },
        ]
      : []),
  ];
}

function _buildLaneRelations(
  input: Readonly<Input>,
  index: number,
  allLaneIds: ReadonlyArray<readonly string[]>,
): StockTextNeighbors[] {
  const aboveLanes = [
    "labels.experiment",
    "labels.prediction",
    ...allLaneIds.slice(0, index).flat(),
  ];
  const belowLanes = [
    ...allLaneIds.slice(index + 1).flat(),
    "labels.observation",
    "observation.value",
    "caption",
  ];
  const labelId = `learners.${index}.label`;
  const indexId = `learners.${index}.index`;
  const valueIds = input.showPredictionValues
    ? [`learners.${index}.value`]
    : [];
  const diffIds = input.showDistanceDifferences
    ? [`learners.${index}.difference`]
    : [];
  return [
    {
      slotId: labelId,
      above: aboveLanes,
      below: belowLanes,
      right: [indexId, ...valueIds, ...diffIds],
    },
    {
      slotId: indexId,
      above: aboveLanes,
      below: [...diffIds, ...belowLanes],
      left: [labelId],
      right: valueIds,
    },
    ..._buildLaneMetricRelations(input, index, aboveLanes, belowLanes),
  ];
}

function _buildFooterRelations(
  flatLaneIds: readonly string[],
): StockTextNeighbors[] {
  const aboveFooter = [
    "labels.experiment",
    "labels.prediction",
    ...flatLaneIds,
  ];
  return [
    {
      slotId: "labels.observation",
      above: aboveFooter,
      below: ["observation.value", "caption"],
      right: ["labels.origin", "track.range"],
    },
    {
      slotId: "observation.value",
      above: [...aboveFooter, "labels.observation"],
      below: ["caption"],
      right: ["labels.origin", "track.range"],
    },
    {
      slotId: "labels.origin",
      left: ["labels.observation", "observation.value"],
      right: ["track.range"],
      below: ["caption"],
    },
    {
      slotId: "track.range",
      left: ["labels.observation", "observation.value", "labels.origin"],
      below: ["caption"],
    },
    {
      slotId: "caption",
      above: [
        ...aboveFooter,
        "labels.observation",
        "observation.value",
        "labels.origin",
        "track.range",
      ],
    },
  ];
}

/**
 * Returns symmetric transitive horizontal and vertical clearance relations
 * for `shared-experiment-predictions` headings, lanes, observation, and track.
 */
export function getSharedExperimentClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const allLaneIds = input.learners.map((_learner, index) => {
    return _getLaneIds(input, index);
  });
  const flatLaneIds = allLaneIds.flat();
  const belowHeadings = [
    ...flatLaneIds,
    "labels.observation",
    "observation.value",
    "caption",
  ];
  const laneRelations = allLaneIds.flatMap((_ids, index) => {
    return _buildLaneRelations(input, index, allLaneIds);
  });
  return [
    {
      slotId: "labels.experiment",
      below: ["labels.prediction", ...belowHeadings],
    },
    {
      slotId: "labels.prediction",
      above: ["labels.experiment"],
      below: belowHeadings,
    },
    ...laneRelations,
    ..._buildFooterRelations(flatLaneIds),
  ];
}
