import type { Input } from "./ColdChainCustody.schema";

/** The three separate facts a stop records, in the order they are drawn. */
export const FACT_KINDS = ["monitoring", "acknowledgement", "seal"] as const;

/** One of the facts a stop records. */
export type FactKind = (typeof FACT_KINDS)[number];

/**
 * Where each fact's mark stands from the middle of its group. A mark keeps
 * its place when another one is hidden.
 */
export const FACT_OFFSETS: Readonly<Record<FactKind, number>> = {
  monitoring: -21,
  acknowledgement: 0,
  seal: 21,
};

type Rect = { x: number; y: number; width: number; height: number };

/** A label's column, its first baseline and the end of the room under it. */
type LabelPlace = { x: number; y: number; width: number; bottom: number };

/** One stop's column. */
export type StopPlace = {
  /** The middle of its heading, its port and every group of facts under it. */
  x: number;
  glyph: { y: number; size: number };
  label: LabelPlace;
};

/** One container's row. */
export type RowPlace = {
  /** The middle of the container. */
  y: number;
  /** How large the container is drawn. */
  containerSize: number;
  /** Everything that belongs to the row stays in here. */
  band: Rect;
  /** The line the container rides on. */
  railY: number;
  /** The middle of the row's facts. */
  factsY: number;
  label: LabelPlace;
  /** Where the container's ID starts, from the middle of the container. */
  id: { x: number; baseline: number; width: number };
};

/** One entry of the legend: its mark, and the words beside it. */
export type EntryPlace = { markX: number; markY: number; label: LabelPlace };

/** Where everything in the picture stands. */
export type CustodyLayout = {
  stops: StopPlace[];
  rows: RowPlace[];
  /** Legend entries by column and row. The last row holds both totals. */
  getEntry: (options: { column: number; row: number }) => EntryPlace;
  /** Ties the legend to the last stop. */
  bracket: { x: number; top: number; y: number; left: number; right: number };
};

const PORT_XS = [280, 510, 740];
const HEADING = { glyphY: 80, glyphSize: 32, y: 111, width: 220, bottom: 147 };
/** The rows share the room above the legend, up to a pitch for few of them. */
const ROWS = { top: 151, height: 250, mostPitch: 72, left: 12, right: 948 };
/** Space between two bands. */
const ROW_GAP = 3;
/**
 * Parts of a row, down from the middle of its container, in the lowest row
 * there is: one of five. Between the rail and the bottom there is just room
 * for the facts and an outline around them, in the widest lines and the
 * loosest hand a theme can name.
 */
const PARTS = { top: -13, rail: 12, facts: 23, bottom: 34 };
/** The container in the lowest row, and in one with room to spare. */
const CONTAINER = { least: 24, most: 26 };
/** How much further down facts stand in rows with room to spare. */
const MOST_FACTS_DROP = 4;
/**
 * The first baseline of a name on several lines, down from the top of a band
 * without room to spare, and how far over its bottom the last line ends. In
 * between, two lines stand clear of the border at any letter spacing.
 */
const NAME = { x: 32, width: 190, first: 13.3, end: 4.6 };
const LEGEND = { x: 32, columnPitch: 305, y: 423, rowPitch: 47, width: 280 };
/** From the end of one entry's words to the first baseline of the next. */
const ENTRY_GAP = 13.2;

function _getStop(x: number): StopPlace {
  const { glyphY, glyphSize, y, width, bottom } = HEADING;
  return {
    x,
    glyph: { y: glyphY, size: glyphSize },
    label: { x, y, width, bottom },
  };
}

function _getRow({
  index,
  numRows,
}: Readonly<{ index: number; numRows: number }>): RowPlace {
  const pitch = Math.min(ROWS.mostPitch, ROWS.height / numRows);
  const height = pitch - ROW_GAP;
  // What is left of a taller band goes above and below its parts.
  const spare = height - (PARTS.bottom - PARTS.top);
  const drop = Math.min(MOST_FACTS_DROP, spare / 3);
  const top = ROWS.top + index * pitch;
  const lift = (spare - drop) / 2;
  const y = top + lift - PARTS.top;
  return {
    y,
    containerSize: Math.min(CONTAINER.most, CONTAINER.least + spare),
    band: { x: ROWS.left, y: top, width: ROWS.right - ROWS.left, height },
    railY: y + PARTS.rail,
    factsY: y + PARTS.facts + drop,
    label: {
      ...{ x: NAME.x, y: top + lift + NAME.first },
      ...{ width: NAME.width, bottom: top + height - NAME.end },
    },
    id: { x: 16, baseline: 4, width: 190 },
  };
}

function _getEntry({
  column,
  row,
}: Readonly<{ column: number; row: number }>): EntryPlace {
  const markX = LEGEND.x + column * LEGEND.columnPitch;
  const y = LEGEND.y + row * LEGEND.rowPitch;
  return {
    markX,
    markY: y - 4,
    label: {
      x: markX + 16,
      y,
      width: LEGEND.width,
      bottom: y + LEGEND.rowPitch - ENTRY_GAP,
    },
  };
}

/**
 * The places of all stops, rows, facts and words of one input. Every part of
 * `ColdChainCustody` is drawn from here, and `getCustodySceneFromFrame` moves
 * the containers between the same stops. So a container, its facts and the
 * heading above them cannot drift apart.
 */
export function getCustodyLayoutFromInput(
  input: Pick<Input, "crates" | "showMonitoring">,
): CustodyLayout {
  const rows = input.crates.map((_, index) => {
    return _getRow({ index, numRows: input.crates.length });
  });
  const { band } = rows[rows.length - 1];
  // Without the monitoring record the legend starts at its second column.
  const firstColumn = input.showMonitoring ? 0 : 1;
  return {
    stops: PORT_XS.map(_getStop),
    rows,
    getEntry: _getEntry,
    bracket: {
      x: PORT_XS[PORT_XS.length - 1],
      top: band.y + band.height + 3,
      y: LEGEND.y - 17,
      left: LEGEND.x + firstColumn * LEGEND.columnPitch - 8,
      right: LEGEND.x + 2 * LEGEND.columnPitch + 16 + LEGEND.width,
    },
  };
}
