import { SEAM } from "../BarRace.constants";
import type { BarClaim, BarRun } from "./raceGeometry.types";

/** Where one stripe may end and the next begin, after `at` shares of ink. */
type Gate = Readonly<{ at: number; low: number; high: number }>;
type Pin = Readonly<{ at: number; y: number }>;

/**
 * The evenest way from one height to another through every gate: a straight
 * line, bent only where a gate holds it.
 */
function _getHeightsThroughGates({
  from,
  to,
  gates,
}: Readonly<{ from: Pin; to: Pin; gates: readonly Gate[] }>): number[] {
  const straight = gates.map(({ at }) => {
    return from.y + ((at - from.at) / (to.at - from.at)) * (to.y - from.y);
  });
  const held = straight.map((y, index) => {
    return Math.min(gates[index].high, Math.max(gates[index].low, y));
  });
  const strains = held.map((y, index) => {
    return Math.abs(y - straight[index]);
  });
  const worst = strains.indexOf(Math.max(0, ...strains));
  if (worst < 0 || strains[worst] === 0) {
    return held;
  }
  const pin = { at: gates[worst].at, y: held[worst] };
  return [
    ..._getHeightsThroughGates({ from, to: pin, gates: gates.slice(0, worst) }),
    pin.y,
    ..._getHeightsThroughGates({
      from: pin,
      to,
      gates: gates.slice(worst + 1),
    }),
  ];
}

/** Bars whose rows run into each other, from the top down. */
function _getClusters(claims: readonly BarClaim[]): BarClaim[][] {
  return claims
    .filter(({ weight }) => {
      return weight > 0;
    })
    .sort((first, second) => {
      return first.box.top - second.box.top;
    })
    .reduce<BarClaim[][]>((clusters, claim) => {
      const last = clusters.at(-1);
      return last && last[last.length - 1].box.bottom > claim.box.top
        ? [...clusters.slice(0, -1), [...last, claim]]
        : [...clusters, [claim]];
    }, []);
}

/**
 * Divides one upright cut through the chart among the bars it meets. Each
 * bar gets one unbroken run inside its own row, in the order the bars are
 * stacked, and rows that share ground share it as evenly as they can. Four
 * bars in one row still get a quarter of it each. `weight` lets a bar that
 * ended near the cut give its share up little by little.
 */
export function getRunsFromClaims(claims: readonly BarClaim[]): BarRun[] {
  return _getClusters(claims).flatMap((cluster) => {
    const shares = cluster.map((_, position) => {
      return cluster.slice(0, position + 1).reduce((sum, { weight }) => {
        return sum + weight;
      }, 0);
    });
    const { top } = cluster[0].box;
    const { bottom } = cluster[cluster.length - 1].box;
    const seams = _getHeightsThroughGates({
      from: { at: 0, y: top },
      to: { at: shares[shares.length - 1], y: bottom },
      gates: cluster.slice(1).map(({ box }, position) => {
        return {
          at: shares[position],
          low: box.top,
          high: cluster[position].box.bottom,
        };
      }),
    });
    const edges = [top, ...seams, bottom];
    return cluster.map(({ index }, position) => {
      return { index, top: edges[position], bottom: edges[position + 1] };
    });
  });
}

/** Half of what is missing between two runs for a whole seam. */
function _getInset({
  upper,
  lower,
}: Readonly<{ upper?: BarRun; lower?: BarRun }>): number {
  return upper && lower
    ? Math.max(0, SEAM - (lower.top - upper.bottom)) / 2
    : 0;
}

/** The runs with bare ground between each two that meet. */
export function getPaintedRuns(runs: readonly BarRun[]): BarRun[] {
  return runs.map((run, position) => {
    const above = _getInset({ upper: runs[position - 1], lower: run });
    const below = _getInset({ upper: run, lower: runs[position + 1] });
    return { ...run, top: run.top + above, bottom: run.bottom - below };
  });
}
