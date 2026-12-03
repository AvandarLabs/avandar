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

function _getNeighborIndexSlices(
  count: number,
  index: number,
): { priorIndices: number[]; laterIndices: number[] } {
  return {
    priorIndices: Array.from({ length: index }, (_unused, prior) => {
      return prior;
    }),
    laterIndices: Array.from(
      { length: count - 1 - index },
      (_unused, offset) => {
        return index + 1 + offset;
      },
    ),
  };
}

function _getParticipantNeighborIds(
  input: Readonly<Input>,
  index: number,
): {
  labelId: string;
  priorLabelIds: string[];
  laterLabelIds: string[];
  stateIds: string[];
  priorStateIds: string[];
  laterStateIds: string[];
} {
  const { priorIndices, laterIndices } = _getNeighborIndexSlices(
    input.participants.length,
    index,
  );
  return {
    labelId: `participants.${index}.label`,
    priorLabelIds: priorIndices.map((prior) => {
      return `participants.${prior}.label`;
    }),
    laterLabelIds: laterIndices.map((later) => {
      return `participants.${later}.label`;
    }),
    stateIds: _getStateIdsForIndex(input, index),
    priorStateIds: priorIndices.flatMap((prior) => {
      return _getStateIdsForIndex(input, prior);
    }),
    laterStateIds: laterIndices.flatMap((later) => {
      return _getStateIdsForIndex(input, later);
    }),
  };
}

function _buildHorizontalParticipantRelations(
  input: Readonly<Input>,
  index: number,
): StockTextNeighbors[] {
  const {
    labelId,
    priorLabelIds,
    laterLabelIds,
    stateIds,
    priorStateIds,
    laterStateIds,
  } = _getParticipantNeighborIds(input, index);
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
      above: priorLabelIds.length > 0 ? priorLabelIds : undefined,
      below: laterLabelIds.length > 0 ? laterLabelIds : undefined,
    },
    ...stateIds.map((slotId) => {
      return {
        slotId,
        above: priorStateIds.length > 0 ? priorStateIds : undefined,
        below: laterStateIds.length > 0 ? laterStateIds : undefined,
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
  const { priorIndices, laterIndices } = _getNeighborIndexSlices(
    input.participants.length,
    index,
  );
  const workId = `participants.${index}.workUnits`;
  const unitId = `participants.${index}.unitLabel`;
  const priorWorkIds = priorIndices.flatMap((prior) => {
    return [
      `participants.${prior}.workUnits`,
      `participants.${prior}.unitLabel`,
    ];
  });
  const laterWorkIds = laterIndices.flatMap((later) => {
    return [
      `participants.${later}.workUnits`,
      `participants.${later}.unitLabel`,
    ];
  });
  return [
    {
      slotId: workId,
      above: [labelId, ...stateIds],
      left: priorWorkIds.length > 0 ? priorWorkIds : undefined,
      right: [unitId, ...laterWorkIds],
    },
    {
      slotId: unitId,
      above: [labelId, ...stateIds],
      left: [...priorWorkIds, workId],
      right: laterWorkIds.length > 0 ? laterWorkIds : undefined,
    },
  ];
}

function _buildVerticalParticipantRelations(
  input: Readonly<Input>,
  index: number,
): StockTextNeighbors[] {
  const {
    labelId,
    priorLabelIds,
    laterLabelIds,
    stateIds,
    priorStateIds,
    laterStateIds,
  } = _getParticipantNeighborIds(input, index);
  const workIds = input.showWorkValues
    ? [`participants.${index}.workUnits`, `participants.${index}.unitLabel`]
    : [];
  return [
    {
      slotId: labelId,
      left: priorLabelIds.length > 0 ? priorLabelIds : undefined,
      right: laterLabelIds.length > 0 ? laterLabelIds : undefined,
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
        left: priorStateIds.length > 0 ? priorStateIds : undefined,
        right: laterStateIds.length > 0 ? laterStateIds : undefined,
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
