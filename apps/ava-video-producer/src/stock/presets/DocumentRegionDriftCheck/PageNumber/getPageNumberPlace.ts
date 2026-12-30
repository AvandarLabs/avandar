import { SAVED_PAGE_BOUNDS } from "../DocumentPageGeometry.constants";
import { TEXT_RULES } from "../DocumentTextRules/textRules.constants";
import type { Box } from "../driftLayout.constants";

type Options = {
  /** The region from the corner of the page. */
  region: Box & { isTiny: boolean };
  /** The width the words are painted with. */
  width: number;
  fontSize: number;
};

/** The usual place, from the corner of the page. */
const USUAL = { x: 8, y: 180 };
/** The least distance of the words from any line. */
const CLEARANCE = 4;
const STEP = 2;
/** The heights that are tried, the usual one first, then up and down. */
const HEIGHTS = [
  ...Array.from({ length: 84 }, (_, index) => {
    return USUAL.y - STEP * index;
  }),
  ...[182, 184, 186, 188, 190],
];

/** Whether two boxes share any place. */
function _isTouching([one, other]: readonly [Box, Box]): boolean {
  return (
    one.x < other.x + other.width &&
    other.x < one.x + one.width &&
    one.y < other.y + other.height &&
    other.y < one.y + one.height
  );
}

/** The four edges of a region, and the line that leads to a tiny one. */
function _getLines({ x, y, width, height, isTiny }: Options["region"]): Box[] {
  const [right, bottom] = [x + width, y + height];
  return [
    { x, y, width, height: 0 },
    { x, y: bottom, width, height: 0 },
    { x, y, width: 0, height },
    { x: right, y, width: 0, height },
    ...(isTiny
      ? [
          {
            ...{ x: x + width / 2, y: bottom, width: 0 },
            height: SAVED_PAGE_BOUNDS.height - bottom,
          },
        ]
      : []),
    ...TEXT_RULES.ys.map((ruleY) => {
      return { x: TEXT_RULES.x, y: ruleY, width: TEXT_RULES.width, height: 0 };
    }),
  ];
}

/**
 * The baseline of the page number from the corner of its page: the usual
 * place, or the nearest one above that no edge and no line runs through.
 */
export function getPageNumberPlace({
  region,
  width,
  fontSize,
}: Readonly<Options>): { x: number; y: number } {
  const lines = _getLines(region);
  const lefts = [
    USUAL.x,
    region.x + USUAL.x,
    region.x + region.width + USUAL.x,
  ];
  const isFree = ({ x, y }: Readonly<{ x: number; y: number }>): boolean => {
    const room = {
      x: x - CLEARANCE,
      y: y - fontSize - CLEARANCE,
      width: width + 2 * CLEARANCE,
      height: 1.3 * fontSize + 2 * CLEARANCE,
    };
    return (
      room.x >= 0 &&
      room.x + room.width <= SAVED_PAGE_BOUNDS.width &&
      room.y >= 0 &&
      lines.every((line) => {
        return !_isTouching([room, line]);
      })
    );
  };
  return (
    HEIGHTS.flatMap((y) => {
      return lefts.map((x) => {
        return { x, y };
      });
    }).find(isFree) ?? USUAL
  );
}
