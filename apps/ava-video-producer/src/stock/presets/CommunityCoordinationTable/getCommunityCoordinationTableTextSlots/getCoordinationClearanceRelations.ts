import { getCoordinationOpenPlaces } from "../CommunityCoordinationTableTextGeometry";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../CommunityCoordinationTable.schema";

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

function _getPlanToRailsEdges(planSlotId: string): RelationEdge[] {
  return [
    ..._pairVertical(planSlotId, "places.0.key"),
    ..._pairVertical(planSlotId, "places.0.label"),
    ..._pairVertical(planSlotId, "teams.0.legendKey"),
    ..._pairVertical(planSlotId, "teams.0.label"),
  ];
}

function _getOpenRequestEdges(
  open: ReturnType<typeof getCoordinationOpenPlaces>,
): RelationEdge[] {
  const perOpen = open.flatMap(({ index }, ordinal) => {
    const keyId = `openRequests.${index}.key`;
    const labelId = `openRequests.${index}.label`;
    const below =
      ordinal === 0
        ? [
            ..._pairVertical(keyId, "places.0.key"),
            ..._pairVertical(labelId, "places.0.label"),
          ]
        : [
            ..._pairVertical(labelId, "teams.0.legendKey"),
            ..._pairVertical(labelId, "teams.0.label"),
          ];
    return [
      ..._pairVertical("planLabels.agreed", keyId),
      ..._pairVertical("planLabels.agreed", labelId),
      ..._pairHorizontal(keyId, labelId),
      ...below,
    ];
  });
  const betweenOpen =
    open.length >= 2
      ? [
          ..._pairHorizontal(
            `openRequests.${open[0].index}.label`,
            `openRequests.${open[1].index}.key`,
          ),
          ..._pairHorizontal(
            `openRequests.${open[0].index}.label`,
            `openRequests.${open[1].index}.label`,
          ),
        ]
      : [];
  return [...perOpen, ...betweenOpen];
}

function _getTopAndOpenEdges(input: Readonly<Input>): RelationEdge[] {
  const open = input.showUnassignedRequests
    ? getCoordinationOpenPlaces(input)
    : [];
  const initialEdges = _getPlanToRailsEdges("planLabels.initial");
  if (open.length === 0) {
    return [...initialEdges, ..._getPlanToRailsEdges("planLabels.agreed")];
  }
  return [...initialEdges, ..._getOpenRequestEdges(open)];
}

function _getPlaceRailEdges(input: Readonly<Input>): RelationEdge[] {
  const count = input.places.length;
  const perPlace = input.places.flatMap((_place, index) => {
    const nextEdges =
      index + 1 < count
        ? [
            ..._pairVertical(
              `places.${index}.requestLabel`,
              `places.${index + 1}.key`,
            ),
            ..._pairVertical(
              `places.${index}.requestLabel`,
              `places.${index + 1}.label`,
            ),
          ]
        : [];
    return [
      ..._pairHorizontal(`places.${index}.key`, `places.${index}.label`),
      ..._pairVertical(`places.${index}.label`, `places.${index}.requestLabel`),
      ...nextEdges,
    ];
  });
  const lastRequest = `places.${count - 1}.requestLabel`;
  return [
    ...perPlace,
    ..._pairVertical(lastRequest, "scenarioCaption"),
    ...(count >= 4 ? _pairHorizontal(lastRequest, "communityLabel") : []),
  ];
}

function _getTeamRailEdges(input: Readonly<Input>): RelationEdge[] {
  const count = input.teams.length;
  const perTeam = input.teams.flatMap((team, index) => {
    const moved = team.initialPlaceId !== team.agreedPlaceId;
    const keys = moved
      ? [`teams.${index}.initialAssignmentKey`, `teams.${index}.assignmentKey`]
      : [`teams.${index}.assignmentKey`];
    const keyEdges = keys.flatMap((keyId) => {
      const nextLegend =
        index + 1 < count
          ? _pairVertical(keyId, `teams.${index + 1}.legendKey`)
          : [];
      return [
        ..._pairHorizontal(keyId, `teams.${index}.serviceLabel`),
        ..._pairVertical(`teams.${index}.legendKey`, keyId),
        ...nextLegend,
      ];
    });
    const nextLabel =
      index + 1 < count
        ? _pairVertical(
            `teams.${index}.serviceLabel`,
            `teams.${index + 1}.label`,
          )
        : [];
    return [
      ..._pairHorizontal(`teams.${index}.legendKey`, `teams.${index}.label`),
      ..._pairVertical(`teams.${index}.label`, `teams.${index}.serviceLabel`),
      ...keyEdges,
      ...nextLabel,
    ];
  });
  return [
    ...perTeam,
    ..._pairVertical(`teams.${count - 1}.serviceLabel`, "communityLabel"),
    ..._pairVertical("communityLabel", "scenarioCaption"),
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

/** Builds symmetric text-to-text clearance relations for coexisting slots. */
export function getCoordinationClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return _collectBySlot([
    ..._getTopAndOpenEdges(input),
    ..._getPlaceRailEdges(input),
    ..._getTeamRailEdges(input),
  ]);
}
