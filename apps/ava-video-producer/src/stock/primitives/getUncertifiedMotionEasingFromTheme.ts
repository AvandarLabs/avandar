import { getChartMotionProgressBounds } from "../presets/legacy/getChartCounterRange";
import type {
  EasingValue,
  ResolvedVideoTheme,
} from "../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";

type MotionCurveKind = "reveal" | "travel" | "entrance" | "exit";

type UncertifiedMotionEasingOptions = {
  theme: ResolvedVideoTheme;
  kinds: readonly MotionCurveKind[];
  neighbors: readonly TextSlotIdentity[];
};

type UncertifiedMotionDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

function _getEasingBounds(easing: EasingValue | undefined): {
  minimum: number;
  maximum: number;
} {
  if (!easing) {
    return { minimum: Number.NaN, maximum: Number.NaN };
  }
  if ("powerInOut" in easing) {
    return Number.isFinite(easing.powerInOut) && easing.powerInOut >= 1
      ? { minimum: 0, maximum: 1 }
      : { minimum: Number.NaN, maximum: Number.NaN };
  }
  const values = [0, 1, easing[1], easing[3]];
  return {
    minimum: Math.min(...values),
    maximum: Math.max(...values),
  };
}

function _getExitProgressBounds(theme: ResolvedVideoTheme): {
  minimum: number;
  maximum: number;
} {
  const { motion } = theme.semantic;
  const easing =
    motion.easingProfile === "authored"
      ? motion.exit.easing
      : motion.easingProfiles[motion.easingProfile];
  return _getEasingBounds(easing);
}

/**
 * Returns an uncertified `scale-arrive` diagnostic when any effective motion
 * curve in `kinds` leaves `[0, 1]` or has non-finite bounds, or `undefined`
 * when every checked curve is certified within `[0, 1]`.
 *
 * Use it in stock text slot producers whose geometry relies on animated ramps
 * staying inside `[0, 1]`, such as travelling cards or unfolding frames.
 */
export function getUncertifiedMotionEasingFromTheme(
  options: Readonly<UncertifiedMotionEasingOptions>,
): UncertifiedMotionDiagnostic | undefined {
  const { theme, kinds, neighbors } = options;
  const violatedKind = kinds.find((kind) => {
    const bounds =
      kind === "exit"
        ? _getExitProgressBounds(theme)
        : getChartMotionProgressBounds(theme, kind);
    return (
      !Number.isFinite(bounds.minimum) ||
      !Number.isFinite(bounds.maximum) ||
      bounds.minimum < 0 ||
      bounds.maximum > 1
    );
  });
  if (!violatedKind) {
    return undefined;
  }
  const profile = theme.semantic.motion.easingProfile;
  return {
    unsupportedGeometry: "scale-arrive",
    unsupportedGeometryField:
      profile === "authored"
        ? `motion.${violatedKind}.easing`
        : `motion.easingProfiles.${profile}`,
    unsupportedNeighbors: neighbors,
  };
}
