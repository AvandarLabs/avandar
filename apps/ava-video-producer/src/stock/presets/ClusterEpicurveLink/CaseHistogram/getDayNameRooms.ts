import {
  getLeastRooms,
  getOneRow,
  getTwoRows,
  LEAST_GAP,
  type NameOptions,
  type NameRoom,
  type NameRows,
} from "./nameRowHelpers";

/** More than twice the space between two words. */
const CLEAR_GAP = 8;

/** What names side by side leave free between them, the best first. */
const GAPS = [
  { gap: CLEAR_GAP, lastGap: CLEAR_GAP },
  { gap: CLEAR_GAP, lastGap: LEAST_GAP },
  { gap: LEAST_GAP, lastGap: LEAST_GAP },
] as const;

function _isWhole({ dayBreaks, unknownBreaks }: Readonly<NameRows>): boolean {
  return dayBreaks + unknownBreaks === 0;
}

/** All ways the names can stand with these gaps, the lowest ones first. */
function _getAllRows(options: Parameters<typeof getOneRow>[0]): NameRows[] {
  const oneRow = getOneRow(options);
  // Two rows take two lines at least.
  if (oneRow && _isWhole(oneRow) && oneRow.numLines <= 2) {
    return [oneRow];
  }
  return [...(oneRow ? [oneRow] : []), ...getTwoRows(options)].sort(
    (first, second) => {
      return first.numLines - second.numLines;
    },
  );
}

/**
 * The room of each name under its own column. The names stand in one row or
 * in two, whichever breaks fewer words, those of the days before those of the
 * unknown cases. They leave a clear gap between them unless a smaller one
 * breaks fewer words.
 */
export function getDayNameRooms(options: Readonly<NameOptions>): NameRoom[] {
  const [best] = GAPS.reduce<NameRows[]>((found, gaps) => {
    return found.some(_isWhole)
      ? found
      : [...found, ..._getAllRows({ ...options, ...gaps })];
  }, []).sort((first, second) => {
    return (
      first.dayBreaks - second.dayBreaks ||
      first.unknownBreaks - second.unknownBreaks
    );
  });
  return best?.rooms ?? getLeastRooms(options);
}
