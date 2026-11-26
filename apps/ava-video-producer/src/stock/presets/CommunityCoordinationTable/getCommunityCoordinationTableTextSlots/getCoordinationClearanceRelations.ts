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

function _pairVerticalBands(
  bands: ReadonlyArray<readonly string[]>,
): RelationEdge[] {
  return bands.flatMap((topBand, topIndex) => {
    return bands.slice(topIndex + 1).flatMap((bottomBand) => {
      return topBand.flatMap((topId) => {
        return bottomBand.flatMap((bottomId) => {
          return _pairVertical(topId, bottomId);
        });
      });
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

function _getPlaceColumnBands(
  input: Readonly<Input>,
): Readonly<{ keys: string[][]; labels: string[][] }> {
  return {
    keys: input.places.map((_place, index) => {
      return [`places.${index}.key`];
    }),
    labels: input.places.flatMap((_place, index) => {
      return [[`places.${index}.label`], [`places.${index}.requestLabel`]];
    }),
  };
}

function _getTeamColumnBands(
  input: Readonly<Input>,
  phase: "initial" | "agreed",
): Readonly<{ keys: string[][]; labels: string[][] }> {
  return {
    keys: input.teams.flatMap((team, index) => {
      const moved = team.initialPlaceId !== team.agreedPlaceId;
      const assignmentKey =
        moved && phase === "initial"
          ? `teams.${index}.initialAssignmentKey`
          : `teams.${index}.assignmentKey`;
      return [[`teams.${index}.legendKey`], [assignmentKey]];
    }),
    labels: input.teams.flatMap((_team, index) => {
      return [[`teams.${index}.label`], [`teams.${index}.serviceLabel`]];
    }),
  };
}

type OpenBandsResult = Readonly<{
  leftKey: string[][];
  leftLabel: string[][];
  rightOpen: string[][];
  horizontal: RelationEdge[];
}>;

function _getOpenBandsAndHorizontal(input: Readonly<Input>): OpenBandsResult {
  const open = input.showUnassignedRequests
    ? getCoordinationOpenPlaces(input)
    : [];
  if (open.length === 0) {
    return { leftKey: [], leftLabel: [], rightOpen: [], horizontal: [] };
  }
  const firstKey = `openRequests.${open[0].index}.key`;
  const firstLabel = `openRequests.${open[0].index}.label`;
  const secondIds =
    open.length >= 2
      ? [
          `openRequests.${open[1].index}.key`,
          `openRequests.${open[1].index}.label`,
        ]
      : [];
  return {
    leftKey: [[firstKey]],
    leftLabel: [[firstLabel]],
    rightOpen: secondIds.length > 0 ? [secondIds] : [],
    horizontal: _pairHorizontalChain([firstKey, firstLabel, ...secondIds]),
  };
}

function _getHorizontalEdges(input: Readonly<Input>): RelationEdge[] {
  const placeHorizontal = input.places.flatMap((_place, index) => {
    return _pairHorizontal(`places.${index}.key`, `places.${index}.label`);
  });
  const teamHorizontal = input.teams.flatMap((team, index) => {
    const moved = team.initialPlaceId !== team.agreedPlaceId;
    const keys = moved
      ? [`teams.${index}.initialAssignmentKey`, `teams.${index}.assignmentKey`]
      : [`teams.${index}.assignmentKey`];
    return [
      ..._pairHorizontal(`teams.${index}.legendKey`, `teams.${index}.label`),
      ...keys.flatMap((keyId) => {
        return _pairHorizontal(keyId, `teams.${index}.serviceLabel`);
      }),
    ];
  });
  const bottomCross =
    input.places.length >= 4
      ? _pairHorizontal(
          `places.${input.places.length - 1}.requestLabel`,
          "communityLabel",
        )
      : [];
  return [...placeHorizontal, ...teamHorizontal, ...bottomCross];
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

function _getPhaseVerticalEdges(
  input: Readonly<Input>,
  phase: "initial" | "agreed",
  open: ReturnType<typeof _getOpenBandsAndHorizontal>,
): RelationEdge[] {
  const plan = phase === "initial" ? "planLabels.initial" : "planLabels.agreed";
  const places = _getPlaceColumnBands(input);
  const teams = _getTeamColumnBands(input, phase);
  const leftKeyOpen = phase === "agreed" ? open.leftKey : [];
  const leftLabelOpen = phase === "agreed" ? open.leftLabel : [];
  const rightOpen = phase === "agreed" ? open.rightOpen : [];
  return [
    ..._pairVerticalBands([
      [plan],
      ...leftKeyOpen,
      ...places.keys,
      ["scenarioCaption"],
    ]),
    ..._pairVerticalBands([
      [plan],
      ...leftLabelOpen,
      ...places.labels,
      ["scenarioCaption"],
    ]),
    ..._pairVerticalBands([
      [plan],
      ...rightOpen,
      ...teams.keys,
      ["communityLabel"],
      ["scenarioCaption"],
    ]),
    ..._pairVerticalBands([
      [plan],
      ...rightOpen,
      ...teams.labels,
      ["communityLabel"],
      ["scenarioCaption"],
    ]),
  ];
}

/**
 * Returns symmetric, transitive text-to-text clearance relations for every
 * coexisting pair of `community-coordination-table` slots.
 */
export function getCoordinationClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const open = _getOpenBandsAndHorizontal(input);
  return _collectBySlot([
    ..._getPhaseVerticalEdges(input, "initial", open),
    ..._getPhaseVerticalEdges(input, "agreed", open),
    ...open.horizontal,
    ..._getHorizontalEdges(input),
  ]);
}
