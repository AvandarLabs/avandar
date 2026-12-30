import type { Input } from "./ProportionalSymbolArea.schema";

/** Digits after the point of a radius that is no simple ratio. */
const NUM_DECIMALS = 2;

function _getCommonDivisor([one, other]: readonly [number, number]): number {
  return other === 0 ? one : _getCommonDivisor([other, one % other]);
}

function _getRadiusRatio([second, first]: readonly [number, number]): string {
  const roots = [Math.sqrt(second), Math.sqrt(first)];
  if (roots.every(Number.isInteger)) {
    return `= ${roots.join(" : ")}`;
  }
  const smaller = Math.min(...roots);
  const parts = roots.map((root) => {
    return root === smaller ? "1" : (root / smaller).toFixed(NUM_DECIMALS);
  });
  return `≈ ${parts.join(" : ")}`;
}

/**
 * The areas and the radiuses of the first two sites as two ratios, second to
 * first, in the smallest whole numbers. A radius that is no whole number is
 * rounded and says so.
 */
export function getAreaRatios([first, second]: Input["sites"]): {
  area: string;
  radius: string;
} {
  const divisor = _getCommonDivisor([second.value, first.value]);
  const parts = [second.value / divisor, first.value / divisor] as const;
  return {
    area: `A₂ : A₁ = ${parts.join(" : ")}`,
    radius: `r₂ : r₁ ${_getRadiusRatio(parts)}`,
  };
}
