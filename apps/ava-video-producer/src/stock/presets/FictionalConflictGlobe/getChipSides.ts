import { prop, propEq } from "@avandar/utils";
import type { GlobePlace } from "./getGlobePlaces";

/** The center of a chip, seen from the center of its mark. */
export type ChipSide = { x: number; y: number };

type Point = { x: number; y: number };

/** A square around a point, `reach` to each side. */
type Square = Point & Readonly<{ reach: number }>;

/** The edge of a chip that carries a case number. */
export const CHIP_SIZE = 18;
/** How far the ink of a mark reaches from its center at most. */
export const MARK_REACH = 10;

const CLEARANCE = 4;
/** A link passes the center of another mark at this distance or further. */
const LINK_CLEARANCE = 15;
/** Marks closer than this are at one place. */
const SAME_PLACE = 0.5;
/** Under the caption, left of the list and over the key. */
const ROOM = { left: 4, right: 606, top: 86, bottom: 508 };

/** Every side a chip may take, the preferred one first. */
const SIDES: readonly ChipSide[] = [
  { x: 24, y: 0 },
  { x: -24, y: 0 },
  { x: 0, y: -24 },
  { x: 0, y: 24 },
  { x: 22.5, y: -22.5 },
  { x: -22.5, y: -22.5 },
  { x: 22.5, y: 22.5 },
  { x: -22.5, y: 22.5 },
  { x: 24, y: -12 },
  { x: -24, y: -12 },
  { x: 24, y: 12 },
  { x: -24, y: 12 },
  { x: 12, y: -24 },
  { x: -12, y: -24 },
  { x: 12, y: 24 },
  { x: -12, y: 24 },
];

function _getSquareDistance({
  first,
  second,
}: Readonly<{ first: Square; second: Square }>): number {
  const reach = first.reach + second.reach;
  return Math.hypot(
    Math.max(0, Math.abs(first.x - second.x) - reach),
    Math.max(0, Math.abs(first.y - second.y) - reach),
  );
}

function _getDistanceToLink({
  point,
  start,
  end,
}: Readonly<{ point: Point; start: Point; end: Point }>): number {
  const [x, y] = [end.x - start.x, end.y - start.y];
  const along =
    ((point.x - start.x) * x + (point.y - start.y) * y) / (x ** 2 + y ** 2);
  const share = Math.min(1, Math.max(0, along));
  return Math.hypot(
    point.x - start.x - share * x,
    point.y - start.y - share * y,
  );
}

function _getChip({
  place,
  side,
}: Readonly<{ place: Point; side: ChipSide }>): Square {
  return { x: place.x + side.x, y: place.y + side.y, reach: CHIP_SIZE / 2 };
}

/** Whether a chip stands clear of everything else in one view. */
function _isClear({
  place,
  side,
  others,
  chips,
}: Readonly<{
  place: Point;
  side: ChipSide;
  /** The other marks in view. */
  others: readonly Point[];
  /** The chips placed before this one. */
  chips: readonly Square[];
}>): boolean {
  const chip = _getChip({ place, side });
  const { reach } = chip;
  // The link leaves its own mark in the direction of its chip.
  const edge = MARK_REACH / Math.max(Math.abs(side.x), Math.abs(side.y));
  const start = { x: place.x + side.x * edge, y: place.y + side.y * edge };
  return (
    chip.x - reach >= ROOM.left &&
    chip.x + reach <= ROOM.right &&
    chip.y - reach >= ROOM.top &&
    chip.y + reach <= ROOM.bottom &&
    chips.every((other) => {
      return _getSquareDistance({ first: chip, second: other }) >= CLEARANCE;
    }) &&
    others.every((mark) => {
      return (
        Math.hypot(mark.x - place.x, mark.y - place.y) < SAME_PLACE ||
        (_getSquareDistance({
          first: chip,
          second: { ...mark, reach: MARK_REACH },
        }) >= CLEARANCE &&
          _getDistanceToLink({ point: mark, start, end: chip }) >=
            LINK_CLEARANCE)
      );
    })
  );
}

/**
 * The places of all cases in one view and in the one after it. The same view
 * twice for the last one.
 */
type Span = readonly [readonly GlobePlace[], readonly GlobePlace[]];

type CaseOptions = {
  spans: readonly Span[];
  /** The case that is being placed. */
  index: number;
  /** The sides of the cases before it, in every span. */
  placed: ReadonlyArray<ReadonlyArray<ChipSide | undefined>>;
};

/** Whether a case faces the viewer at some time between two views. */
function _isInView({
  span,
  index,
}: Readonly<{ span: Span; index: number }>): boolean {
  return span.some((places) => {
    return places[index].isFront;
  });
}

/**
 * Whether one case can have its chip on one side from one view to the next.
 * It must be clear at both, so that it is clear at any time between them.
 */
function _isFree({
  spans,
  index,
  placed,
  view,
  side,
}: Readonly<
  CaseOptions & Readonly<{ view: number; side: ChipSide }>
>): boolean {
  const span = spans[view];
  return (
    _isInView({ span, index }) &&
    span.every((places) => {
      return _isClear({
        place: places[index],
        side,
        others: places.filter((_other, position) => {
          return position !== index && _isInView({ span, index: position });
        }),
        chips: placed.flatMap((sides, position) => {
          const taken = sides[view];
          return taken
            ? [_getChip({ place: places[position], side: taken })]
            : [];
        }),
      });
    })
  );
}

/** The side that stays free the longest from one view on, if any is free. */
function _getBestSide(
  options: Readonly<CaseOptions & Readonly<{ view: number }>>,
): ChipSide | undefined {
  const { spans, view } = options;
  const free = SIDES.map((side) => {
    const blocked = spans.findIndex((_span, later) => {
      return later >= view && !_isFree({ ...options, view: later, side });
    });
    return { side, until: blocked < 0 ? spans.length : blocked };
  });
  const longest = Math.max(...free.map(prop("until")));
  return longest > view ? free.find(propEq("until", longest))?.side : undefined;
}

/** One case's side in every span, given the chips placed before it. */
function _getSidesOfCase(
  options: Readonly<CaseOptions>,
): Array<ChipSide | undefined> {
  return options.spans.reduce<Array<ChipSide | undefined>>(
    (sides, _span, view) => {
      const current = view > 0 ? sides[view - 1] : undefined;
      const isKept =
        current !== undefined && _isFree({ ...options, view, side: current });
      return [...sides, isKept ? current : _getBestSide({ ...options, view })];
    },
    [],
  );
}

/**
 * The side of its mark on which every case carries its number, for each view
 * of a sweep. A chip takes the side that stays clear the longest, and the
 * first in a fixed order of those that do as well. It keeps that side until
 * something gets in its way, so it never jitters. A case is left out while it
 * is off view and where no side is clear. The first index is the case, the
 * second the view. A side holds from its view on until the next one.
 */
export function getChipSides(
  views: ReadonlyArray<readonly GlobePlace[]>,
): Array<Array<ChipSide | undefined>> {
  const spans = views.map((places, view): Span => {
    return [places, views[view + 1] ?? places];
  });
  return views[0].reduce<Array<Array<ChipSide | undefined>>>(
    (placed, _place, index) => {
      return [...placed, _getSidesOfCase({ spans, index, placed })];
    },
    [],
  );
}
