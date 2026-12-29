import { useMemo } from "react";
import { getOpaqueColor } from "../../../primitives/getOpaqueColor/getOpaqueColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getClearColor, LEAST_CONTRAST } from "./clearColorHelpers";
import { getQuietColor } from "./getQuietColor";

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
  /** What holds credits, and envelopes that wait. Quieter than the accent. */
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

/** Every color of the stage as the theme paints it, without an alpha. */
function _getStage({ groundFill: fill }: Readonly<Tokens["color"]>): string[] {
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

/**
 * The theme's colors, each clear of what it is painted on. The lines and tags
 * of a card cross its edge, so they are clear of the card and of the stage.
 */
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
  const stage = _getStage(color);
  const surface = getOpaqueColor({ color: color.surface, behind: stage[0] });
  const cards = [...stage, surface];
  const { active, text } = LEAST_CONTRAST;
  /** As clear as a line on a card, unless told otherwise. */
  const getClear = (
    options: Readonly<{
      color: string;
      least?: number;
      grounds?: readonly string[];
    }>,
  ): string => {
    const goals = [color.text, ...extremes];
    const line = { least: LEAST_CONTRAST.shape, grounds: cards };
    return getClearColor({ goals, ...line, ...options });
  };
  const tag = getClear({ color: color.highlight });
  const accent = getClear({ color: ownAccent, least: active });
  const waiting = getClear({ color: color.inactive });
  return {
    accent,
    poolCount: getClear({ color: accent, least: text, grounds: stage }),
    envelopeCount: getClear({ color: accent, least: text, grounds: [surface] }),
    frame: getQuietColor({
      ...{ color: waiting, active: accent },
      ...{ stage, grounds: cards },
    }),
    person: getClear({ color: color.textMuted, grounds: stage }),
    coordinator: getClear({ color: color.accentAlt, grounds: stage }),
    tag,
    tagNumber: getClear({ color: stage[0], least: text, grounds: [tag] }),
    flexible: getClear({ color: color.accentAlt }),
    mark: getClear({ color: color.text, least: text, grounds: [surface] }),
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
