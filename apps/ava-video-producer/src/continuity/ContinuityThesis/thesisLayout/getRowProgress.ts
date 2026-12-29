/**
 * How much of each row's line is drawn once a share of all of them is. The
 * rows of a takeaway are underlined in reading order, at one speed whatever
 * their lengths, for example half of a second row after a first one as long.
 */
export function getRowProgress({
  progress,
  widths,
}: Readonly<{ progress: number; widths: readonly number[] }>): number[] {
  if (progress >= 1) {
    return widths.map(() => {
      return 1;
    });
  }
  const total = widths.reduce((sum, width) => {
    return sum + width;
  }, 0);
  return widths.map((width, index) => {
    const before = widths.slice(0, index).reduce((sum, earlier) => {
      return sum + earlier;
    }, 0);
    return Math.max(0, Math.min(1, (progress * total - before) / width));
  });
}
