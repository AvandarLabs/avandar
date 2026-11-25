import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ReadinessLatch.schema";

function _getStateIdsForIndex(input: Readonly<Input>, index: number): string[] {
  if (!input.showParticipantStates) {
    return [];
  }
  return input.participants[index].ready
    ? [`participants.${index}.waiting`, `participants.${index}.ready`]
    : [`participants.${index}.waiting`];
}

function _getParticipantNeighborIds(
  input: Readonly<Input>,
  index: number,
): {
  labelId: string;
  stateIds: string[];
  prevStateIds: string[];
  nextStateIds: string[];
} {
  const count = input.participants.length;
  return {
    labelId: `participants.${index}.label`,
    stateIds: _getStateIdsForIndex(input, index),
    prevStateIds: index > 0 ? _getStateIdsForIndex(input, index - 1) : [],
    nextStateIds:
      index + 1 < count ? _getStateIdsForIndex(input, index + 1) : [],
  };
}

function _buildHorizontalParticipantRelations(
  input: Readonly<Input>,
  index: number,
): StockTextNeighbors[] {
  const count = input.participants.length;
  const { labelId, stateIds, prevStateIds, nextStateIds } =
    _getParticipantNeighborIds(input, index);
  const workRelations: StockTextNeighbors[] = input.showWorkValues
    ? [
        {
          slotId: `participants.${index}.workUnits`,
          right: [`participants.${index}.unitLabel`],
        },
        {
          slotId: `participants.${index}.unitLabel`,
          left: [`participants.${index}.workUnits`],
        },
      ]
    : [];
  return [
    {
      slotId: labelId,
      above: index > 0 ? [`participants.${index - 1}.label`] : undefined,
      below:
        index + 1 < count ? [`participants.${index + 1}.label`] : undefined,
    },
    ...stateIds.map((slotId) => {
      return {
        slotId,
        above: prevStateIds.length > 0 ? prevStateIds : undefined,
        below: nextStateIds.length > 0 ? nextStateIds : undefined,
      };
    }),
    ...workRelations,
  ];
}

function _buildVerticalWorkRelations(
  input: Readonly<Input>,
  index: number,
  labelId: string,
  stateIds: readonly string[],
): StockTextNeighbors[] {
  if (!input.showWorkValues) {
    return [];
  }
  const count = input.participants.length;
  const workId = `participants.${index}.workUnits`;
  const unitId = `participants.${index}.unitLabel`;
  return [
    {
      slotId: workId,
      above: [labelId, ...stateIds],
      left: index > 0 ? [`participants.${index - 1}.unitLabel`] : undefined,
      right: [unitId],
    },
    {
      slotId: unitId,
      above: [labelId, ...stateIds],
      left: [workId],
      right:
        index + 1 < count ? [`participants.${index + 1}.workUnits`] : undefined,
    },
  ];
}

function _buildVerticalParticipantRelations(
  input: Readonly<Input>,
  index: number,
): StockTextNeighbors[] {
  const count = input.participants.length;
  const { labelId, stateIds, prevStateIds, nextStateIds } =
    _getParticipantNeighborIds(input, index);
  const workIds = input.showWorkValues
    ? [`participants.${index}.workUnits`, `participants.${index}.unitLabel`]
    : [];
  return [
    {
      slotId: labelId,
      left: index > 0 ? [`participants.${index - 1}.label`] : undefined,
      right:
        index + 1 < count ? [`participants.${index + 1}.label`] : undefined,
      below:
        stateIds.length + workIds.length > 0
          ? [...stateIds, ...workIds]
          : undefined,
    },
    ...stateIds.map((slotId) => {
      return {
        slotId,
        above: [labelId],
        below: workIds.length > 0 ? workIds : undefined,
        left: prevStateIds.length > 0 ? prevStateIds : undefined,
        right: nextStateIds.length > 0 ? nextStateIds : undefined,
      };
    }),
    ..._buildVerticalWorkRelations(input, index, labelId, stateIds),
  ];
}

/**
 * Declares transitive pairwise neighbor clearance relations across participant
 * ribbon labels for `getReadinessRibbonSlots`.
 */
export function getReadinessRibbonRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const horizontal = input.orientation === "horizontal";
  return input.participants.flatMap((_unused, index) => {
    return horizontal
      ? _buildHorizontalParticipantRelations(input, index)
      : _buildVerticalParticipantRelations(input, index);
  });
}
