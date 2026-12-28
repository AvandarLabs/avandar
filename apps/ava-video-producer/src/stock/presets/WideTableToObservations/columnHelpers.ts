import { prop } from "@avandar/utils";

/** A column of a table: where it starts and how wide it is. */
export type Column = { x: number; width: number };

/** What a column takes to hold its longest label on one line. */
export type ColumnNeed = {
  width: number;
  /** What it never gives up, for figures that must not be broken. */
  least?: number;
};

/** Enough halvings to find a width to a thousandth of a unit. */
const NUM_HALVINGS = 20;

function _getSum(widths: readonly number[]): number {
  return widths.reduce((sum, width) => {
    return sum + width;
  }, 0);
}

/** Widths for columns that need too much together, the widest cut first. */
function _getCutWidths({
  needs,
  room,
}: Readonly<{ needs: readonly ColumnNeed[]; room: number }>): number[] {
  const getWidths = (widest: number): number[] => {
    return needs.map(({ width, least = 0 }) => {
      return Math.max(least, Math.min(width, widest));
    });
  };
  const { fitting } = Array.from({ length: NUM_HALVINGS }).reduce<{
    fitting: number;
    tooWide: number;
  }>(
    ({ fitting: from, tooWide: to }) => {
      const middle = (from + to) / 2;
      return _getSum(getWidths(middle)) <= room
        ? { fitting: middle, tooWide: to }
        : { fitting: from, tooWide: middle };
    },
    { fitting: 0, tooWide: room },
  );
  return getWidths(fitting);
}

/** Whether every column gets what it needs. */
export function hasRoomForColumns({
  needs,
  room,
}: Readonly<{ needs: readonly ColumnNeed[]; room: number }>): boolean {
  return _getSum(needs.map(prop("width"))) <= room;
}

/**
 * Lays columns side by side in a room. What they do not need is shared out
 * evenly. If they need more than there is, the widest ones give up some of
 * it, and their labels take several lines.
 */
export function getColumns({
  needs,
  room,
  left,
}: Readonly<{
  needs: readonly ColumnNeed[];
  room: number;
  left: number;
}>): Column[] {
  const free = room - _getSum(needs.map(prop("width")));
  const widths = hasRoomForColumns({ needs, room })
    ? needs.map(({ width }) => {
        return width + free / needs.length;
      })
    : _getCutWidths({ needs, room });
  return widths.map((width, index) => {
    return { x: left + _getSum(widths.slice(0, index)), width };
  });
}
