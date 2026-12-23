import { propEq } from "@avandar/utils";
import {
  BALLOT_BOX,
  FOLDED_PAPER,
  SIDE_SCREEN,
  TALLY_LANES,
  TALLY_PAPER,
  WAITING_PITCH,
} from "./ballotScene.constants";
import type { Input } from "../ResidentBudgetBallots.schema";

type Ballot = Input["ballots"][number];
type Project = Input["projects"][number];

/** A resting place in canvas units. */
export type BallotRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** One column of the count. */
export type TallyLane = {
  /** Undefined in the lane that holds abstentions. */
  project: Project | undefined;
  x: number;
  width: number;
};

/** One ballot after its resident has let go of it. */
export type TallyPaper = {
  ballot: Ballot;
  /** Where the authored ballot stands in the input, for text diagnostics. */
  fieldIndex: number;
  laneIndex: number;
  /** Left edge of the paper while it is inside the box, and above it. */
  waitingX: number;
  slot: BallotRect;
};

/** Where every ballot goes, with nothing that says who cast it. */
export type TallyPlan = {
  lanes: TallyLane[];
  /** Every ballot in the order it is brought out, moved and counted. */
  papers: TallyPaper[];
  /** Bare canvas between the closest two papers of a lane. */
  slotGap: number;
};

type LaneBallot = { ballot: Ballot; fieldIndex: number };

type GetRoutesOptions = {
  lane: TallyLane;
  /** Waiting places of the lane's papers, in the order they are left. */
  places: readonly number[];
  size: { height: number; gap: number };
};

/** Left edges of papers side by side above a container's opening. */
function _getWaitingPlaces({
  container,
  numPapers,
}: Readonly<{
  container: Readonly<{ x: number; width: number }>;
  numPapers: number;
}>): number[] {
  const margin = 4;
  const pitch = Math.min(
    WAITING_PITCH,
    (container.width - 2 * margin - FOLDED_PAPER.width) /
      Math.max(1, numPapers - 1),
  );
  const span = (numPapers - 1) * pitch + FOLDED_PAPER.width;
  const left = container.x + (container.width - span) / 2;
  return Array.from({ length: numPapers }, (_, index) => {
    return left + index * pitch;
  });
}

/** Height and gap of the papers in every lane, set by the fullest one. */
function _getSlotSize({
  tallyArrangement,
  fullestLane,
}: Readonly<{
  tallyArrangement: Input["tallyArrangement"];
  fullestLane: number;
}>): { height: number; gap: number } {
  const { minHeight, maxHeight, gap, perRow } = TALLY_PAPER;
  const numRows =
    tallyArrangement === "rows" ? Math.ceil(fullestLane / perRow) : fullestLane;
  const pitch = Math.min(
    maxHeight + gap,
    (TALLY_LANES.height + 1) / Math.max(1, numRows),
  );
  const height = Math.max(minHeight, pitch - gap);
  return { height, gap: pitch - height };
}

/** Where a paper waits, and the slot it goes to from there. */
type PaperRoute = {
  waitingX: number;
  slot: BallotRect;
  /** Place of the slot in its lane, read from the left and the bottom up. */
  place: number;
};

/**
 * Waiting places of a lane in the order they are left. A paper slides at the
 * height of its slot, so the nearest place goes first and nobody is passed.
 * Places in front of the lane before come last: by then the slots are higher
 * than that lane's papers.
 */
function _getPlacesInOrder({
  lane,
  places,
}: Readonly<{ lane: TallyLane; places: readonly number[] }>): number[] {
  const isInFront = (place: number) => {
    return place < lane.x - TALLY_LANES.gutter / 2;
  };
  return [
    ...places.filter((place) => {
      return !isInFront(place);
    }),
    ...places.filter(isInFront).reverse(),
  ];
}

/** The routes of a lane stacked paper on paper, from the bottom up. */
function _getStackRoutes({
  lane,
  places,
  size: { height, gap },
}: Readonly<GetRoutesOptions>): PaperRoute[] {
  return places.map((waitingX, row) => {
    const y = TALLY_LANES.bottom - height - row * (height + gap);
    return {
      waitingX,
      slot: { x: lane.x, y, width: lane.width, height },
      place: row,
    };
  });
}

/**
 * The routes of a lane with two papers to a row. The two never swap sides,
 * and the first one out is the one whose slot is not in the other's way.
 */
function _getRowRoutes({
  lane,
  places,
  size: { height, gap },
}: Readonly<GetRoutesOptions>): PaperRoute[] {
  const { perRow, rowGutter } = TALLY_PAPER;
  const width = (lane.width - rowGutter) / perRow;
  const rightX = lane.x + width + rowGutter;
  return Array.from({ length: Math.ceil(places.length / perRow) }, (_, row) => {
    const y = TALLY_LANES.bottom - height - row * (height + gap);
    const [left, right] = places
      .slice(row * perRow, (row + 1) * perRow)
      .sort((first, second) => {
        return first - second;
      });
    const toLeft = {
      waitingX: left,
      slot: { x: lane.x, y, width, height },
      place: row * perRow,
    };
    if (right === undefined) {
      return [toLeft];
    }
    const toRight = {
      waitingX: right,
      slot: { x: rightX, y, width, height },
      place: row * perRow + 1,
    };
    return right >= rightX ? [toLeft, toRight] : [toRight, toLeft];
  }).flat();
}

function _getLanes(projects: Input["projects"]): TallyLane[] {
  const pitch = TALLY_LANES.width / (projects.length + 1);
  return [...projects, undefined].map((project, index) => {
    return {
      project,
      x: TALLY_LANES.left + index * pitch,
      width: pitch - TALLY_LANES.gutter,
    };
  });
}

/** The ballots of every lane, by ID, whichever resident they are from. */
function _getBallotsByLane({
  lanes,
  ballots,
}: Readonly<{
  lanes: readonly TallyLane[];
  ballots: Input["ballots"];
}>): LaneBallot[][] {
  const entries = ballots.map((ballot, fieldIndex): LaneBallot => {
    return { ballot, fieldIndex };
  });
  return lanes.map(({ project }) => {
    return entries
      .filter(({ ballot }) => {
        return ballot.projectId === (project?.id ?? null);
      })
      .sort((first, second) => {
        return first.ballot.id < second.ballot.id ? -1 : 1;
      });
  });
}

/**
 * Sorts the ballots by where they end up: projects in authored order, then
 * abstentions, and by ballot ID inside a lane. The order residents appear in
 * leaves no trace, so two inputs that only shuffle the residents give the
 * same plan. Read by `getBallotSceneFromFrame`.
 */
export function getTallyPlanFromInput(
  input: Pick<Input, "projects" | "ballots" | "tallyArrangement">,
): TallyPlan {
  const { projects, ballots, tallyArrangement } = input;
  const isInRows = tallyArrangement === "rows";
  const lanes = _getLanes(projects);
  const ballotsByLane = _getBallotsByLane({ lanes, ballots });
  const size = _getSlotSize({
    tallyArrangement,
    fullestLane: Math.max(
      ...ballotsByLane.map((laneBallots) => {
        return laneBallots.length;
      }),
    ),
  });
  const numAbstained = ballots.filter(propEq("projectId", null)).length;
  const waitingPlaces = [
    ..._getWaitingPlaces({
      container: BALLOT_BOX,
      numPapers: ballots.length - numAbstained,
    }),
    ..._getWaitingPlaces({ container: SIDE_SCREEN, numPapers: numAbstained }),
  ];
  const getRoutes = isInRows ? _getRowRoutes : _getStackRoutes;
  const papers = lanes.flatMap((lane, laneIndex) => {
    const laneBallots = ballotsByLane[laneIndex];
    const firstRank = ballotsByLane.slice(0, laneIndex).flat().length;
    const places = _getPlacesInOrder({
      lane,
      places: waitingPlaces.slice(firstRank, firstRank + laneBallots.length),
    });
    return getRoutes({ lane, places, size }).map(
      ({ place, ...route }): TallyPaper => {
        return { ...laneBallots[place], ...route, laneIndex };
      },
    );
  });
  return {
    lanes,
    papers,
    slotGap: isInRows ? Math.min(size.gap, TALLY_PAPER.rowGutter) : size.gap,
  };
}
