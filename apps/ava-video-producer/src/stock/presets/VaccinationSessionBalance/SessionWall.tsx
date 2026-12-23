import { getSketchPathsFromShape } from "../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import { SketchedShape } from "../../primitives/SketchedShape";
import type { ResolvedSketchProfile } from "../../../videoTheme/videoTheme.types";
import type { ReactNode } from "react";

type Props = {
  /**
   * The wall's path. `give` is how far a hand-drawn line may stray, so the
   * path can step back from units by that much. It is 0 for a smooth line.
   */
  getPath: (give: number) => string;
  profile: ResolvedSketchProfile;
  stroke: string;
  strokeWidth: number;
};

type SketchedPath = { d: string; profile: ResolvedSketchProfile };

/**
 * The farthest any part of a hand-drawn wall may stray from its smooth line.
 * Units and labels stand a few pixels from both sides of most walls.
 */
const MAX_STRAY = 1.5;

/** Stands in for a seed of 0. It is above every seed a theme may hold. */
const ZERO_SEED = 10_000;

/**
 * The profile with a seed that fixes its wobble. RoughJS drops a seed's
 * fraction and reads 0 as no seed, which would draw every process of one
 * render differently.
 */
function _getSeededProfile(
  profile: ResolvedSketchProfile,
): ResolvedSketchProfile {
  return { ...profile, seed: Math.floor(profile.seed) || ZERO_SEED };
}

function _getCoordinates({ d, profile }: Readonly<SketchedPath>): number[] {
  return getSketchPathsFromShape({
    shape: { kind: "path", d },
    profile,
    paint: { stroke: "currentColor", strokeWidth: 1 },
  }).flatMap((path) => {
    return path.d
      .split(/[\sA-Z,]+/)
      .filter(Boolean)
      .map(Number);
  });
}

/**
 * The profile, less rough where its line would stray too far. Every point's
 * offset is proportional to the roughness, so the difference between the
 * full and the half profile is half of the line's stray.
 */
function _getSteadyProfile({
  d,
  profile,
}: Readonly<SketchedPath>): ResolvedSketchProfile {
  const { roughness } = profile;
  const halfway = _getCoordinates({
    d,
    profile: { ...profile, roughness: roughness / 2 },
  });
  const stray = Math.max(
    0,
    ..._getCoordinates({ d, profile }).map((coordinate, index) => {
      return 2 * Math.abs(coordinate - halfway[index]);
    }),
  );
  return stray <= MAX_STRAY
    ? profile
    : { ...profile, roughness: (roughness * MAX_STRAY) / stray };
}

/**
 * One wall, lid or leader of the session, smooth or hand-drawn as the theme
 * asks. A hand-drawn wall keeps its wobble small enough that it never
 * reaches the units beside it. Used by the carrier, the used panel, the
 * trays and each recipient's pocket.
 */
export function SessionWall({
  getPath,
  profile,
  stroke,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const d = getPath(profile.roughness === 0 ? 0 : MAX_STRAY);
  return (
    <SketchedShape
      shape={{ kind: "path", d }}
      profile={_getSteadyProfile({ d, profile: _getSeededProfile(profile) })}
      fill="none"
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  );
}
