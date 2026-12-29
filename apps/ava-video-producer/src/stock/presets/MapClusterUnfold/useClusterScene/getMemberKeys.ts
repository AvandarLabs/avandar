/** The fewest numbers in a row that are written as a span. */
const LEAST_SPAN = 3;

/** The numbers of some points as they stand in the list, as short as can be. */
function _getKeysFromIndexes(indexes: readonly number[]): string {
  const runs = indexes.reduce<number[][]>((all, index) => {
    const last = all.at(-1);
    return last && last[last.length - 1] === index - 1
      ? [...all.slice(0, -1), [...last, index]]
      : [...all, [index]];
  }, []);
  return runs
    .flatMap((run) => {
      const keys = run.map((index) => {
        return String(index + 1);
      });
      return keys.length < LEAST_SPAN ? keys : [`${keys[0]}–${keys.at(-1)}`];
    })
    .join(", ");
}

/**
 * The numbers of the points in one place, for example `1, 2`. Where several
 * groups meet, each keeps its own part: `1, 2 + 3, 4`.
 */
export function getMemberKeys(
  groups: ReadonlyArray<readonly number[]>,
): string {
  return groups
    .filter(({ length }) => {
      return length > 0;
    })
    .map(_getKeysFromIndexes)
    .join(" + ");
}
