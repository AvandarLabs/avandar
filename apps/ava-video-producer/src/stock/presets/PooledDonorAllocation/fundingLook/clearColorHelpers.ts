import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { getOpaqueColor } from "../../../primitives/getOpaqueColor/getOpaqueColor";
import { valGte } from "@avandar/utils";

/** What stands out enough, as WCAG 2 contrast ratios. */
export const LEAST_CONTRAST = {
  /** A line or a filled shape. */
  shape: 3,
  /** A line that tells what is done from what still waits. */
  active: 4,
  /** A number or a mark. */
  text: 4.5,
} as const;

/** From a color to another one, in equal steps. */
const SHARES = Array.from({ length: 11 }, (_, index) => {
  return index / 10;
});

/** The least contrast of a color with anything that it is painted on. */
export function getLeastContrast({
  color,
  grounds,
}: Readonly<{ color: string; grounds: readonly string[] }>): number {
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
 * A color that stands out from everything it may be painted on. One that does
 * stays as it is. Any other one is mixed with one of the goals, but only as
 * far as it takes. If no mix is enough, it is the one that stands out most.
 */
export function getClearColor({
  color,
  goals,
  grounds,
  least,
}: Readonly<{
  color: string;
  /** What it may be mixed with where it does not stand out, best first. */
  goals: readonly string[];
  /** Every opaque color that it may be painted on. */
  grounds: readonly string[];
  least: number;
}>): string {
  if (getLeastContrast({ color, grounds }) >= least) {
    return color;
  }
  const own = getOpaqueColor({ color, behind: grounds[0] });
  const mixes = goals.flatMap((goal) => {
    return SHARES.map((opacity) => {
      return getOpaqueColor({ color: goal, behind: own, opacity });
    });
  });
  const contrasts = mixes.map((mix) => {
    return getLeastContrast({ color: mix, grounds });
  });
  const clear = contrasts.findIndex(valGte(least));
  return mixes[
    clear === -1 ? contrasts.indexOf(Math.max(...contrasts)) : clear
  ];
}
