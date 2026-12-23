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

/** Left edges of papers side by side above a container's opening. */
function _getWaitingEdges({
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

type GetSlotOptions = {
  lane: TallyLane;
  place: number;
  size: { height: number; gap: number };
  isInRows: boolean;
  /** Whether the right half of a row is filled before the left. */
  startsRight: boolean;
};

/** The slot of one paper in its lane, counted from the bottom. */
function _getSlot({
  lane,
  place,
  size: { height, gap },
  isInRows,
  startsRight,
}: Readonly<GetSlotOptions>): BallotRect {
  const { perRow, rowGutter } = TALLY_PAPER;
  const row = isInRows ? Math.floor(place / perRow) : place;
  const y = TALLY_LANES.bottom - height - row * (height + gap);
  if (!isInRows) {
    return { x: lane.x, y, width: lane.width, height };
  }
  const width = (lane.width - rowGutter) / perRow;
  const isRight = (place % perRow === 0) === startsRight;
  return {
    x: lane.x + (isRight ? width + rowGutter : 0),
    y,
    width,
    height,
  };
}

/**
 * Gives every slot of a lane the free waiting place nearest to it, so that no
 * paper has to pass over another that still waits.
 */
function _getNearestEdges({
  slots,
  edges,
}: Readonly<{
  slots: readonly BallotRect[];
  edges: readonly number[];
}>): number[] {
  return slots.reduce<number[]>((taken, slot) => {
    const free = edges.filter((edge) => {
      return !taken.includes(edge);
    });
    const nearest = free.reduce((best, edge) => {
      return Math.abs(edge - slot.x) < Math.abs(best - slot.x) ? edge : best;
    });
    return [...taken, nearest];
  }, []);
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

type GetLanePapersOptions = {
  lane: TallyLane;
  laneIndex: number;
  laneBallots: readonly LaneBallot[];
  waitingEdges: readonly number[];
  size: { height: number; gap: number };
  isInRows: boolean;
};

/** The papers of one lane, each with its waiting place and its slot. */
function _getLanePapers({
  lane,
  laneIndex,
  laneBallots,
  waitingEdges,
  size,
  isInRows,
}: Readonly<GetLanePapersOptions>): TallyPaper[] {
  const container = lane.project ? BALLOT_BOX : SIDE_SCREEN;
  const startsRight = lane.x >= container.x + container.width / 2;
  const slots = laneBallots.map((_, place) => {
    return _getSlot({ lane, place, size, isInRows, startsRight });
  });
  const edges = _getNearestEdges({ slots, edges: waitingEdges });
  return laneBallots.map((entry, place) => {
    return {
      ...entry,
      laneIndex,
      waitingX: edges[place],
      slot: slots[place],
    };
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
  const waitingEdges = [
    ..._getWaitingEdges({
      container: BALLOT_BOX,
      numPapers: ballots.length - numAbstained,
    }),
    ..._getWaitingEdges({ container: SIDE_SCREEN, numPapers: numAbstained }),
  ];
  const papers = lanes.flatMap((lane, laneIndex) => {
    const laneBallots = ballotsByLane[laneIndex];
    const firstRank = ballotsByLane.slice(0, laneIndex).flat().length;
    return _getLanePapers({
      lane,
      laneIndex,
      laneBallots,
      size,
      isInRows,
      waitingEdges: waitingEdges.slice(
        firstRank,
        firstRank + laneBallots.length,
      ),
    });
  });
  return {
    lanes,
    papers,
    slotGap: isInRows ? Math.min(size.gap, TALLY_PAPER.rowGutter) : size.gap,
  };
}
