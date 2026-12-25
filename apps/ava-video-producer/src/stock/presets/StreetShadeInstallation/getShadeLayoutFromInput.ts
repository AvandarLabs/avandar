import { propEq } from "@avandar/utils";
import type { Input } from "./StreetShadeInstallation.schema";

/** The places that do not depend on the input. */
export const SHADE_PLACES = {
  /** Site names, and the size of each site. */
  names: { x: 45, width: 225 },
  /** Every bar. Its whole width is the whole area of its site. */
  bar: { x: 285, width: 600, height: 30 },
  /** The four amounts over each bar, `step` apart. */
  amounts: { x: 285, step: 150, width: 130 },
  /** The box around all rows. `rows` is where the first one starts. */
  panel: { left: 33, right: 927, top: 90, heads: 103, rows: 158 },
  /**
   * The names of the installations and the word for their stage. Each has a
   * sample `indent` in front of it, and `gap` is the space between the two.
   */
  keys: {
    left: 285,
    right: 905,
    nameWidth: 320,
    stageWidth: 238,
    indent: 22,
    gap: 18,
  },
} as const;

/** The place of one site: its amounts, its bar and what is installed there. */
export type ShadeRow = {
  top: number;
  barY: number;
  /** The line of each installation of this site, in authored order. */
  keys: Array<{ index: number; y: number }>;
  bottom: number;
};

const ROWS_BOTTOM = 526;
/** From the top of a row to its bar, and to its first installation. */
const BAR_OFFSET = 22;
const KEYS_OFFSET = 57;
const KEY_HEIGHT = 31;
const ROW_PADDING = 4;
/** The most that rows move apart when there are few of them. */
const LARGEST_GAP = 80;

/**
 * Where each site stands. A row is as tall as its installations need, and
 * rows move apart as far as there is room.
 */
export function getShadeLayoutFromInput({
  zones,
  installations,
}: Readonly<Input>): { rows: ShadeRow[]; bottom: number } {
  const heights = zones.map(({ id }) => {
    const numKeys = installations.filter(propEq("zoneId", id)).length;
    return KEYS_OFFSET + numKeys * KEY_HEIGHT + ROW_PADDING;
  });
  const used = heights.reduce((sum, height) => {
    return sum + height;
  }, 0);
  const free = ROWS_BOTTOM - SHADE_PLACES.panel.rows - used;
  const gap = Math.min(LARGEST_GAP, free / Math.max(1, zones.length - 1));
  const rows = zones.map(({ id }, row): ShadeRow => {
    const top = heights.slice(0, row).reduce((y, height) => {
      return y + height + gap;
    }, SHADE_PLACES.panel.rows as number);
    const keys = installations
      .map(({ zoneId }, index) => {
        return { zoneId, index };
      })
      .filter(propEq("zoneId", id))
      .map(({ index }, line) => {
        return { index, y: top + KEYS_OFFSET + line * KEY_HEIGHT };
      });
    return {
      top,
      barY: top + BAR_OFFSET,
      keys,
      bottom: top + heights[row],
    };
  });
  return { rows, bottom: rows[rows.length - 1].bottom };
}
