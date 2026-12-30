type Range = { start: number; end: number };

/** Source spans for CleanupCells when the edit has a unique witness. */
export function getCleanupEditRanges(
  before: string,
  after: string,
): Range[] | undefined {
  // Restrict indexed highlights to single-unit, left-to-right graphemes.
  if (!/^[\x20-\x7e]+$/u.test(before) || !/^[\x20-\x7e]+$/u.test(after)) {
    return undefined;
  }

  if (before.toLowerCase() === after.toLowerCase()) {
    return Array.from(before).flatMap((character, start) => {
      return character !== after[start] ? [{ start, end: start + 1 }] : [];
    });
  }

  const removed = before.length - after.length;
  if (removed > 0) {
    const positions = Array.from({ length: after.length + 1 }, (_, start) => {
      return start;
    }).filter((start) => {
      return before.slice(0, start) + before.slice(start + removed) === after;
    });
    return positions.length === 1
      ? [{ start: positions[0], end: positions[0] + removed }]
      : undefined;
  }

  const differences = Array.from(before).flatMap((character, start) => {
    return character !== after[start] ? [{ start, end: start + 1 }] : [];
  });
  return removed === 0 && differences.length === 1 ? differences : undefined;
}
