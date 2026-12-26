import {
  LOCATION_BADGE_RADIUS,
  MAP_PLOT,
  POINT_MARK,
} from "../MapClusterUnfold.constants";
import { getBoxesFromPlace, getFreePlace } from "./freePlaceHelpers";
import { getMemberKeys } from "./getMemberKeys";
import type { Input } from "../MapClusterUnfold.schema";
import type { FreePlace, Leader, Obstacles } from "./freePlaceHelpers";
import type { ClusterPlace } from "./getClusterPlaces";

type Circle = { x: number; y: number; radius: number };

/** The count of one place, and where it stands. */
export type CountPlace = { x: number; y: number; leader?: Leader };

/** What stands at one place while no point moves. */
export type RestPlace = {
  place: ClusterPlace;
  count: CountPlace | undefined;
  /** The numbers of its points, unless a mark holds its own. */
  keys: (FreePlace & { text: string }) | undefined;
};

type RestLayoutOptions = {
  input: Input;
  places: readonly ClusterPlace[];
  /** Whether the points stand in their groups. */
  isTogether: boolean;
  /** The room one text of numbers takes. */
  getTextSize: (text: string) => { width: number; height: number };
};

/** The rings and marks at the places themselves, and what points left. */
function _getCircles({
  input: { points },
  places,
  isTogether,
}: Readonly<Omit<RestLayoutOptions, "getTextSize">>): Circle[] {
  const marks = places.map(({ x, y, isCounted, isCrowded, markRadius }) => {
    const radius = isCounted && !isCrowded ? LOCATION_BADGE_RADIUS : markRadius;
    return { x, y, radius };
  });
  const origins = isTogether
    ? points.map(({ x, y }) => {
        return {
          x: MAP_PLOT.x + (x * MAP_PLOT.width) / 100,
          y: MAP_PLOT.y + (y * MAP_PLOT.height) / 100,
          radius: POINT_MARK.originRadius,
        };
      })
    : [];
  return [...marks, ...origins];
}

/** Rings that would run into another one stand beside their place. */
function _getCounts({
  places,
  circles,
}: Readonly<{
  places: readonly ClusterPlace[];
  circles: readonly Circle[];
}>): Array<FreePlace | undefined> {
  const side = 2 * LOCATION_BADGE_RADIUS + 2;
  return places.reduce<Array<FreePlace | undefined>>((placed, place) => {
    const { x, y, isCounted, isCrowded, markRadius } = place;
    const boxes = placed.flatMap((other) => {
      return other ? getBoxesFromPlace(other) : [];
    });
    return [
      ...placed,
      isCounted && isCrowded
        ? getFreePlace({
            mark: { x, y, radius: markRadius },
            size: { width: side, height: side },
            obstacles: { circles, boxes },
          })
        : undefined,
    ];
  }, []);
}

/** The numbers at one place, or undefined where its mark holds its number. */
function _getKeysText({
  input: { points, clusters },
  place: { members, isCounted, markRadius },
  isTogether,
}: Readonly<
  Pick<RestLayoutOptions, "input" | "isTogether"> & { place: ClusterPlace }
>): string | undefined {
  if (!isCounted && markRadius >= POINT_MARK.numberRadius) {
    return undefined;
  }
  return getMemberKeys(
    isTogether
      ? clusters.map(({ id }) => {
          return members.filter((member) => {
            return points[member].clusterId === id;
          });
        })
      : [members],
  );
}

/**
 * Where the counts and the numbers of all places stand while no point moves.
 * A number stands in its mark and a count in its ring. Only where others are
 * too close do they stand beside the place, with a short line to it.
 */
export function getRestLayout(
  options: Readonly<RestLayoutOptions>,
): RestPlace[] {
  const { input, places, isTogether, getTextSize } = options;
  const circles = _getCircles(options);
  const counts = _getCounts({ places, circles });
  const getBoxes = (own: number): Obstacles["boxes"] => {
    return counts.flatMap((count, index) => {
      const [box, ...line] = count ? getBoxesFromPlace(count) : [];
      return box && index !== own ? [box, ...line] : line;
    });
  };
  return places.reduce<RestPlace[]>((rest, place, index) => {
    const { isCounted, markRadius, x, y } = place;
    const ring = counts[index];
    const middle = ring
      ? { x: ring.x + ring.width / 2, y: ring.y + ring.height / 2 }
      : { x, y };
    const text = _getKeysText({ input, place, isTogether });
    const boxes = rest.flatMap(({ keys }) => {
      return keys ? getBoxesFromPlace(keys) : [];
    });
    const keys = text
      ? getFreePlace({
          mark: {
            ...middle,
            radius: isCounted ? LOCATION_BADGE_RADIUS : markRadius,
          },
          size: getTextSize(text),
          obstacles: { circles, boxes: [...getBoxes(index), ...boxes] },
        })
      : undefined;
    return [
      ...rest,
      {
        place,
        count: isCounted ? { ...middle, leader: ring?.leader } : undefined,
        keys: keys && text ? { ...keys, text } : undefined,
      },
    ];
  }, []);
}
