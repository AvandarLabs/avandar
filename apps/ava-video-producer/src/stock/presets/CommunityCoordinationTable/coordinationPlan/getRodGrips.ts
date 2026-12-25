import { MARKER_HALF } from "./coordinationPlan.constants";
import type { RodGrip, StagePoint } from "./coordinationPlan.types";

type Options = Readonly<{
  /** The slot the marker is lifted from. */
  from: StagePoint;

  /** The slot reserved for it at the other place. */
  to: StagePoint;

  /** The centers of all places. */
  places: readonly StagePoint[];

  /** Which corner of every place is the marker's: -1 or 1 on each axis. */
  corner: StagePoint;
}>;

/** A way to hold the marker, and how much worse it is than the best one. */
export type PricedGrip = Readonly<{ grip: RodGrip; price: number }>;

/** How far the end of the rod is from the edges of the marker's corner. */
const CORNER_ROOM = 2.5;

/** How far the arm reaches out to the side. */
const ARM_REACHES = [9, 13, 20, 32, 48, 66, 90] as const;

/** How far the arm goes down on its way, or up. */
const ARM_DROPS = [0, 7, -7, 16, -16, 30, -30] as const;

/** How far an arm that goes through a gap between places reaches past it. */
const GAP_REACHES = [12, 28, 44] as const;

/** The longest way from the marker to a gap that an arm goes through. */
const FARTHEST_GAP = 90;

/** How the rod may lean. */
const ROD_LEANS = [
  0, 0.04, -0.04, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4,
] as const;

/** What each unit of the arm costs. */
const ARM_COST = 0.5;

/** What a rod costs that leans by its whole height. */
const LEAN_COST = 120;

/** Finds the middles of the gaps between every two places. */
function _getGaps(places: readonly StagePoint[]): readonly StagePoint[] {
  return places.flatMap((first, index) => {
    return places.slice(index + 1).map((second) => {
      return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
    });
  });
}

/** Lists the arms that reach from either slot through a gap between places. */
function _getGapArms({
  from,
  to,
  places,
  contact,
}: Readonly<
  Omit<Options, "corner"> & { contact: StagePoint }
>): readonly StagePoint[] {
  return [from, to].flatMap((slot) => {
    return _getGaps(places).flatMap((gap) => {
      const way = {
        x: gap.x - slot.x - contact.x,
        y: gap.y - slot.y - contact.y,
      };
      const distance = Math.hypot(way.x, way.y);
      return distance === 0 || distance > FARTHEST_GAP
        ? []
        : GAP_REACHES.map((reach) => {
            const scale = (distance + reach) / distance;
            return { x: way.x * scale, y: way.y * scale };
          });
    });
  });
}

/** Lists the arms that reach to either side of the marker, or to neither. */
function _getSideArms(): readonly StagePoint[] {
  return [
    { x: 0, y: 0 },
    ...ARM_REACHES.flatMap((reach) => {
      return ARM_DROPS.flatMap((y) => {
        return [
          { x: reach, y },
          { x: -reach, y },
        ];
      });
    }),
  ];
}

/**
 * Lists the ways to hold the marker by the one corner that sticks out of its
 * place, the simplest first. A rod that ends there does not have to cross the
 * outline of the place to reach the marker.
 */
export function getRodGrips({
  from,
  to,
  places,
  corner,
}: Options): readonly PricedGrip[] {
  const contact = {
    x: corner.x * (MARKER_HALF.width + CORNER_ROOM),
    y: corner.y * (MARKER_HALF.height + CORNER_ROOM),
  };
  return [..._getSideArms(), ..._getGapArms({ from, to, places, contact })]
    .flatMap((arm) => {
      const bend = { x: contact.x + arm.x, y: contact.y + arm.y };
      const armPrice = Math.hypot(arm.x, arm.y) * ARM_COST;
      return ROD_LEANS.map((lean) => {
        return {
          grip: { contact, bend, lean },
          price: armPrice + Math.abs(lean) * LEAN_COST,
        };
      });
    })
    .sort((first, second) => {
      return first.price - second.price;
    });
}
