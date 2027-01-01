import path from "node:path";
import type { TestLane } from "../getTestLanes/getTestLanes";

/** The test files one process runs, in order. */
export type TestGroup = Readonly<{
  files: readonly string[];
  react: TestLane["react"];
}>;

/**
 * Most files in one process. Each process loads the renderers again, and a
 * larger group keeps more drawn frames in memory.
 */
export const MAX_GROUP_FILES = 12;

/** The folder a test belongs to, without the folders that only hold tests. */
function _getSubject(file: string): string {
  return path.posix.dirname(file).replace(/\/__tests__(?:\/.*)?$/, "");
}

function _splitSubject(files: readonly string[]): string[][] {
  const length = Math.ceil(files.length / MAX_GROUP_FILES);
  return Array.from({ length }, (_part, index) => {
    const start = index * MAX_GROUP_FILES;
    return files.slice(start, start + MAX_GROUP_FILES);
  });
}

/** Fills one group after another with whole subjects. */
function _splitLane(files: readonly string[]): string[][] {
  const subjects = [...Map.groupBy(files, _getSubject).values()];
  return subjects.flatMap(_splitSubject).reduce<string[][]>((groups, part) => {
    const last = groups.at(-1);
    return last && last.length + part.length <= MAX_GROUP_FILES
      ? [...groups.slice(0, -1), [...last, ...part]]
      : [...groups, part];
  }, []);
}

/**
 * Splits test files into the groups that each run in one process: files of
 * one lane, in the order they are given. The tests of one subject stay
 * together as far as they fit, because they draw the same frames and what
 * one file has drawn the next can read.
 */
export function makeTestGroups({
  files,
  lanes,
}: Readonly<{
  files: readonly string[];
  lanes: ReadonlyMap<string, TestLane>;
}>): TestGroup[] {
  const filesByLane = Map.groupBy(files, (file) => {
    return lanes.get(file)!.id;
  });
  return [...filesByLane.values()].flatMap((laneFiles) => {
    const { react } = lanes.get(laneFiles[0])!;
    return _splitLane(laneFiles).map((group) => {
      return { files: group, react };
    });
  });
}
