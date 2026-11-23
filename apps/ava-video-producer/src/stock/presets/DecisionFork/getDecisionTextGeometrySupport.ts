import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
/**
 * Names effect outsets that DecisionFork's intrinsic text regions cannot
 * certify.
 */
export function getDecisionTextGeometrySupport(
  role: ResolvedTypeStyle,
): "text-effect" | undefined {
  return (role.textShadow && role.textShadow.alpha > 0) ||
    (role.glow && role.glow.opacity > 0)
    ? "text-effect"
    : undefined;
}
