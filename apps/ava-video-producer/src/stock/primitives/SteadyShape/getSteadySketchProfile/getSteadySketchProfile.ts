import {
  getSketchPathsFromShape,
  type SketchPaint,
  type SketchShape,
} from "../../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import type { ResolvedSketchProfile } from "../../../../videoTheme/videoTheme.types";

/** How far a hand-drawn line may stray from the edge it draws. */
const MAX_STRAY = 1.5;

type SketchedOutline = {
  shape: SketchShape;
  profile: ResolvedSketchProfile;
  paint: SketchPaint;
};

function _getCoordinates(outline: Readonly<SketchedOutline>): number[] {
  return getSketchPathsFromShape(outline).flatMap(({ d }) => {
    return d
      .split(/[\sA-Z,]+/)
      .filter(Boolean)
      .map(Number);
  });
}

/**
 * The theme's sketch profile, less rough where a line as long as this one
 * would stray too far. RoughJS bows a line in proportion to its length, so a
 * wobble that suits a small icon throws a large box across the canvas. Read
 * by `SteadyShape` and `SteadyRect`.
 *
 * The offset of every point of a straight line is proportional to the
 * roughness, so the difference between the full and the half profile is half
 * of the line's stray. An ellipse also keeps a small fixed offset that no
 * roughness removes and that is not counted here.
 */
export function getSteadySketchProfile({
  shape,
  profile,
  paint,
}: Readonly<SketchedOutline>): ResolvedSketchProfile {
  const { roughness } = profile;
  const halfway = _getCoordinates({
    shape,
    paint,
    profile: { ...profile, roughness: roughness / 2 },
  });
  const stray = Math.max(
    0,
    ..._getCoordinates({ shape, paint, profile }).map((coordinate, index) => {
      return 2 * Math.abs(coordinate - halfway[index]);
    }),
  );
  return stray <= MAX_STRAY
    ? profile
    : { ...profile, roughness: (roughness * MAX_STRAY) / stray };
}
