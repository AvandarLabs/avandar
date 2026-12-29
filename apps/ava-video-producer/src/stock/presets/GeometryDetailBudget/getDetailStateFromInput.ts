import { DETAIL_CUES, TEST_SHARES } from "./detailCues.constants";
import { makeDetailSimplificationFromInput } from "./makeDetailSimplificationFromInput";
import type { Input } from "./GeometryDetailBudget.schema";

type Simplification = ReturnType<typeof makeDetailSimplificationFromInput>;

/** One test of a chord, and the frames on which its parts are known. */
export type DetailTest = Simplification["events"][number] & {
  startsAt: number;
  farthestAt: number;
  distanceAt: number;
  verdictAt: number;
};

/** What is known about a point: nothing yet, that it stays, or that it goes. */
export type VertexState = "open" | "kept" | "removed";

/** Everything that is known on one frame. */
export type DetailState = {
  /** The tests that have begun, in their order. */
  tests: DetailTest[];
  /** The test that has no verdict yet. */
  activeTest: DetailTest | undefined;
  /** How many tests have their verdict. */
  numVerdicts: number;
  vertexStates: VertexState[];
  /** The points that are known to stay, in the order of the line. */
  keptIndices: number[];
  /** The points that are known to go, each with its way to the line. */
  removed: Simplification["removed"];
};

/** All tests one after the other, in equal parts of the time for them. */
function _getTests({ events }: Simplification): DetailTest[] {
  const { firstTest, lastVerdict } = DETAIL_CUES;
  const numFrames = Math.floor((lastVerdict - firstTest + 1) / events.length);
  return events.map((event, index) => {
    const startsAt = firstTest + index * numFrames;
    const verdictAt =
      index === events.length - 1 ? lastVerdict : startsAt + numFrames - 1;
    const getFrame = (share: number): number => {
      return startsAt + Math.round(share * (verdictAt - startsAt));
    };
    return {
      ...event,
      startsAt,
      farthestAt: getFrame(TEST_SHARES.farthest),
      distanceAt: getFrame(TEST_SHARES.distance),
      verdictAt,
    };
  });
}

/**
 * The state of the simplification on a frame. The plot, the list and the
 * counts all read it, so a verdict reaches them together.
 */
export function getDetailStateFromInput({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): DetailState {
  const simplification = makeDetailSimplificationFromInput(input);
  const tests = _getTests(simplification).filter(({ startsAt }) => {
    return frame >= startsAt;
  });
  const decided = tests.filter(({ verdictAt }) => {
    return frame >= verdictAt;
  });
  const vertexStates = input.vertices.map((_vertex, index): VertexState => {
    const isEnd = index === 0 || index === input.vertices.length - 1;
    const isKept = decided.some(({ split, farthest }) => {
      return split && farthest === index;
    });
    const isRemoved = decided.some(({ split, start, end }) => {
      return !split && index > start && index < end;
    });
    if (isEnd || isKept) {
      return "kept";
    }
    return isRemoved ? "removed" : "open";
  });
  return {
    tests,
    activeTest: tests[decided.length],
    numVerdicts: decided.length,
    vertexStates,
    keptIndices: vertexStates.flatMap((state, index) => {
      return state === "kept" ? [index] : [];
    }),
    removed: simplification.removed.filter(({ index }) => {
      return vertexStates[index] === "removed";
    }),
  };
}
