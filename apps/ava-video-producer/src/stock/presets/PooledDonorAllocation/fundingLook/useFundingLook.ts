import { useMemo } from "react";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getClearColor, LEAST_CONTRAST } from "./getClearColor";
import { getOpaqueColor } from "./getOpaqueColor";

/** The widest a line may get before it runs into what stands next to it. */
const WIDEST_LINE = 3;
/** The pool's tint, before the theme's tint strength. */
const POOL_TINT = 0.025;
/** How many colors of a gradient are looked at, from one end to the other. */
const NUM_COLORS = 9;

/** The colors and line widths of one clip, for every part of the picture. */
export type FundingLook = {
  /** Credits, counts, and whatever has received credits. */
  accent: string;
  /** A count in the pool, and one on the face of an envelope. */
  poolCount: string;
  envelopeCount: string;
  /** What holds credits without having them: trays, pool, envelopes. */
  frame: string;
  person: string;
  /** The coordinator with the bracket. */
  coordinator: string;
  /** The tag of a request, and the number on it. */
  tag: string;
  tagNumber: string;
  /** The diamond of a credit that may go to any request. */
  flexible: string;
  /** The mark of a donor on a credit. */
  mark: string;
  /** The face of credits and envelopes. Nothing shows through it. */
  surface: string;
  poolTint: number;
  lines: {
    credit: number;
    bracket: number;
    tray: number;
    pool: number;
    envelope: number;
  };
};

type Tokens = ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;

/** Every color of the ground as the theme paints it, without an alpha. */
function _getGrounds({
  groundFill: fill,
}: Readonly<Tokens["color"]>): string[] {
  const ends = fill.type === "solid" ? [fill.color] : [fill.from, fill.to];
  const [first, last = first] = ends.map((color) => {
    return getOpaqueColor({ color, behind: color });
  });
  const colors = Array.from({ length: NUM_COLORS }, (_, index) => {
    const opacity = index / (NUM_COLORS - 1);
    return getOpaqueColor({ color: last, behind: first, opacity });
  });
  return [...new Set(colors)];
}

type Colors = Omit<FundingLook, "lines" | "poolTint">;

/** The theme's colors, each clear of what it is painted on. */
function _getColors({
  color,
  accent: ownAccent,
  extremes,
}: Readonly<{
  color: Tokens["color"];
  accent: string;
  /** Black and white. */
  extremes: readonly string[];
}>): Colors {
  const grounds = _getGrounds(color);
  const goals = [color.text, ...extremes];
  const surface = getOpaqueColor({ color: color.surface, behind: grounds[0] });
  const getLine = (line: string): string => {
    const { shape: least } = LEAST_CONTRAST;
    return getClearColor({ color: line, goals, least, grounds });
  };
  const getText = (
    options: Readonly<{ color: string; grounds: readonly string[] }>,
  ): string => {
    return getClearColor({ goals, least: LEAST_CONTRAST.text, ...options });
  };
  const tag = getLine(color.highlight);
  const accent = getLine(ownAccent);
  return {
    accent,
    poolCount: getText({ color: accent, grounds }),
    envelopeCount: getText({ color: accent, grounds: [surface] }),
    frame: getLine(color.inactive),
    person: getLine(color.textMuted),
    coordinator: getLine(color.accentAlt),
    tag,
    tagNumber: getText({ color: grounds[0], grounds: [tag] }),
    flexible: getLine(color.accentAlt),
    mark: getText({ color: color.text, grounds: [surface] }),
    surface,
  };
}

/**
 * How everything looks under the theme, for `PooledDonorAllocation` to hand
 * to its parts. A theme's colors stay as they are where they can be seen, and
 * its lines are as wide as it says where that leaves room.
 */
export function useFundingLook(accent: string): FundingLook {
  const { color, stroke } = GraphicThemeHooks.useGraphicTokens();
  const { black, white } = GraphicThemeHooks.useGraphicTheme().mantine;
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const colors = useMemo(() => {
    return _getColors({ color, accent, extremes: [black, white] });
  }, [color, accent, black, white]);
  const getWidth = (width: number): number => {
    return Math.min(WIDEST_LINE, scales.stroke(width));
  };
  return {
    ...colors,
    poolTint: scales.wash(POOL_TINT),
    lines: {
      credit: getWidth(stroke.outline),
      bracket: getWidth(stroke.default),
      tray: getWidth(stroke.default),
      pool: getWidth(stroke.outline),
      envelope: getWidth(stroke.outline),
    },
  };
}
