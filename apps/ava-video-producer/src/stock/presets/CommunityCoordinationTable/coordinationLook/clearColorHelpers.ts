import { valGte } from "@avandar/utils";
import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { getOpaqueColor } from "../../../primitives/getOpaqueColor/getOpaqueColor";

type ColorOnGrounds = {
  color: string;

  /** Every opaque color that it may be painted on. */
  grounds: readonly string[];
};

/** From one color to another in equal steps. */
const SHARES = Array.from({ length: 21 }, (_unused, index) => {
  return index / 20;
});

/** Measures the least contrast of a color with anything it is painted on. */
export function getLeastContrast({
  color,
  grounds,
}: Readonly<ColorOnGrounds>): number {
  return Math.min(
    ...grounds.map((ground) => {
      return TextContrast.getContrastRatioFromColors({
        foreground: getOpaqueColor({ color, behind: ground }),
        background: ground,
      });
    }),
  );
}

/**
 * Finds a color that stands out from everything it may be painted on. One that
 * does stays as it is. Any other one is mixed with a goal, but only as far as
 * it takes. Without a mix that is enough, it is the one that stands out most.
 */
export function getClearColor({
  color,
  grounds,
  goals,
  least,
}: Readonly<
  ColorOnGrounds &
    Readonly<{
      /** What it may be mixed with, the best one first. */
      goals: readonly string[];
      least: number;
    }>
>): string {
  if (getLeastContrast({ color, grounds }) >= least) {
    return color;
  }
  const own = getOpaqueColor({ color, behind: grounds[0] });
  const mixes = goals.flatMap((goal) => {
    return SHARES.map((share) => {
      return getOpaqueColor({ color: goal, behind: own, opacity: share });
    });
  });
  const contrasts = mixes.map((mix) => {
    return getLeastContrast({ color: mix, grounds });
  });
  const clear = contrasts.findIndex(valGte(least));
  return mixes[clear < 0 ? contrasts.indexOf(Math.max(...contrasts)) : clear];
}

/**
 * Finds a color for what only waits. One that stands out less than `most`
 * stays as it is. Any other one fades into its ground as far as it takes.
 */
export function getQuietColor({
  color,
  ground,
  most,
}: Readonly<{ color: string; ground: string; most: number }>): string {
  const mixes = SHARES.map((share) => {
    return getOpaqueColor({ color, behind: ground, opacity: 1 - share });
  });
  return (
    mixes.find((mix) => {
      return getLeastContrast({ color: mix, grounds: [ground] }) <= most;
    }) ?? color
  );
}
