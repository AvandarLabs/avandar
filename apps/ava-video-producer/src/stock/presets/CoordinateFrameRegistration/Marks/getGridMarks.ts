import {
  getStagePoint,
  MARK_REACH,
  type GridName,
  type Point,
} from "../registrationPlaces.constants";
import { getPlateSeats, type PlateSeat } from "./getPlateSeats";
import type { Landmark } from "../getLandmarksFromInput";

/** The one mark of a place, for every landmark that is there. */
export type GridMark = {
  /** The coordinates of its first landmark, which no other mark has. */
  name: string;
  point: Point;
  /** Half its width. */
  reach: number;
  landmarks: Landmark[];
  /** Where its numbers stand, if there is no room for one inside. */
  seat: PlateSeat | undefined;
};

type Place = Pick<GridMark, "name" | "point" | "landmarks">;

/** The space between two marks that both hold their number. */
const SPACE = 3;
/** Half the width of the smallest mark that still has a shape. */
const LEAST_REACH = 4;
/** Half the space between two marks that are drawn smaller to stay apart. */
const HALF_SPACE = 1;
/** Two marks this close, less than one unit, cannot be told from one. */
const SAME_SPOT = 2;

/**
 * The places of a grid with everything that is there. A landmark right beside
 * an earlier one shares its place.
 */
function _getPlaces({
  landmarks,
  grid,
}: Readonly<{ landmarks: readonly Landmark[]; grid: GridName }>): Place[] {
  return landmarks.reduce<Place[]>((places, landmark) => {
    const at = landmark.at[grid];
    const point = getStagePoint({ grid, at });
    const shared = places.find((place) => {
      const [across, down] = [point.x - place.point.x, point.y - place.point.y];
      return Math.hypot(across, down) < SAME_SPOT;
    });
    return shared
      ? places.map((place) => {
          return place === shared
            ? { ...place, landmarks: [...place.landmarks, landmark] }
            : place;
        })
      : [...places, { name: `${at.x},${at.y}`, point, landmarks: [landmark] }];
  }, []);
}

/** How far apart two marks are, as their shapes meet: round or slanted. */
function _getApart({
  grid,
  points: [one, other],
}: Readonly<{ grid: GridName; points: readonly [Point, Point] }>): number {
  const [across, down] = [Math.abs(one.x - other.x), Math.abs(one.y - other.y)];
  return grid === "source" ? Math.hypot(across, down) : across + down;
}

/**
 * The marks of all landmarks in one of the grids. Each stands on the exact
 * place of its first landmark. A mark holds its number, unless another
 * landmark is on the same spot or so close that one mark would cover the
 * other's number. Then the marks are smaller, and their numbers stand beside
 * them.
 */
export function getGridMarks({
  landmarks,
  grid,
}: Readonly<{ landmarks: readonly Landmark[]; grid: GridName }>): GridMark[] {
  const places = _getPlaces({ landmarks, grid });
  const numbered = MARK_REACH.numbered[grid];
  const marks = places.map((place) => {
    const nearest = Math.min(
      Infinity,
      ...places
        .filter(({ name }) => {
          return name !== place.name;
        })
        .map(({ point }) => {
          return _getApart({ grid, points: [place.point, point] });
        }),
    );
    const isNumbered =
      place.landmarks.length === 1 && nearest >= 2 * numbered + SPACE;
    const plain = Math.max(
      LEAST_REACH,
      Math.min(MARK_REACH.plain[grid], nearest / 2 - HALF_SPACE),
    );
    return { ...place, isNumbered, reach: isNumbered ? numbered : plain };
  });
  const seats = getPlateSeats({ marks, grid });
  return marks.map(({ isNumbered: _isNumbered, ...mark }, index) => {
    return { ...mark, seat: seats[index] };
  });
}
