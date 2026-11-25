import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../SharedJigPreparation.schema";

const ACTION_IDS = [
  "labels.prepare",
  "labels.apply",
  "labels.retained",
] as const;

function _getStationRelations(
  collaboratorIds: readonly string[],
  workpieceIds: readonly string[],
): StockTextNeighbors[] {
  const nameRelations = collaboratorIds.map((slotId, index) => {
    return {
      slotId,
      above: ["labels.example", ...ACTION_IDS, "guide.label"],
      below: [workpieceIds[index], "makerLabel"],
      left: collaboratorIds.slice(0, index),
      right: collaboratorIds.slice(index + 1),
    };
  });
  const workpieceRelations = workpieceIds.map((slotId, index) => {
    return {
      slotId,
      above: [
        "labels.example",
        ...ACTION_IDS,
        "guide.label",
        collaboratorIds[index],
      ],
      below: ["makerLabel"],
      left: workpieceIds.slice(0, index),
      right: workpieceIds.slice(index + 1),
    };
  });
  return [...nameRelations, ...workpieceRelations];
}

function _getTopAndGuideRelations(
  collaboratorIds: readonly string[],
  workpieceIds: readonly string[],
): StockTextNeighbors[] {
  const belowGuide = [...collaboratorIds, ...workpieceIds, "makerLabel"];
  const actionRelations: StockTextNeighbors[] = ACTION_IDS.map((slotId) => {
    return {
      slotId,
      above: ["labels.example"],
      below: ["guide.label", ...belowGuide],
    };
  });
  return [
    {
      slotId: "labels.example",
      below: [...ACTION_IDS, "guide.label", ...belowGuide],
    },
    ...actionRelations,
    {
      slotId: "guide.label",
      above: ["labels.example", ...ACTION_IDS],
      below: belowGuide,
    },
  ];
}

/**
 * Returns symmetric transitive horizontal and vertical clearance relations
 * across every caption, guide, station, and maker label of
 * `shared-jig-preparation`.
 */
export function getJigClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const collaboratorIds = input.collaborators.map((_collaborator, index) => {
    return `collaborators.${index}.label`;
  });
  const workpieceIds = input.collaborators.map((_collaborator, index) => {
    return `collaborators.${index}.workpieceLabel`;
  });
  return [
    ..._getTopAndGuideRelations(collaboratorIds, workpieceIds),
    ..._getStationRelations(collaboratorIds, workpieceIds),
    {
      slotId: "makerLabel",
      above: [
        "labels.example",
        ...ACTION_IDS,
        "guide.label",
        ...collaboratorIds,
        ...workpieceIds,
      ],
    },
  ];
}
