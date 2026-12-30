/**
 * Shares a height out to rows. All rows are equally high, except for those
 * that need more than that.
 */
export function getRowHeights({
  needs,
  height,
}: Readonly<{ needs: readonly number[]; height: number }>): number[] {
  const level = [...needs]
    .sort((first, second) => {
      return second - first;
    })
    .reduce(
      ({ left, share }, need, index) => {
        return need > share
          ? {
              left: left - need,
              share: (left - need) / Math.max(1, needs.length - index - 1),
            }
          : { left, share };
      },
      { left: height, share: height / needs.length },
    ).share;
  return needs.map((need) => {
    return Math.max(need, level);
  });
}
