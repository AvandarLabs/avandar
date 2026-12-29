import {
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
  type StockThemeExtreme,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import type {
  ResolvedVideoSemantic,
  VideoThemeSource,
} from "../../../../videoTheme/videoTheme.types";

function _makeMotionExtreme({
  name,
  ...motion
}: Readonly<{ name: string } & Record<string, unknown>>): StockThemeExtreme {
  return {
    name,
    themeId: "classic",
    patches: [{ other: { video: { semantic: { motion } } } }],
  };
}

/** Every theme a preset must hold under, by name. */
const THEMES: ReadonlyMap<string, StockThemeExtreme> = new Map(
  [
    ...["classic", "avandar", "figtree-studio", "inter-studio"].map(
      (themeId) => {
        return { name: themeId, themeId, patches: [] };
      },
    ),
    ...STOCK_THEME_EXTREMES,
    {
      name: "studio-line-height-3.5",
      themeId: "figtree-studio",
      patches: [
        {
          other: {
            video: {
              semantic: { text: { graphic: { data: { lineHeight: 3.5 } } } },
            },
          },
        },
      ],
    },
    _makeMotionExtreme({
      name: "slowest-everything",
      tempo: 0.8,
      staggerScale: 3,
      loopFade: { graphic: 30 },
      travel: { easing: [0.34, 1.56, 0.64, 1] },
    }),
    _makeMotionExtreme({ name: "list-stagger-5", stagger: { list: 5 } }),
    _makeMotionExtreme({
      name: "slow-straight-reveal",
      reveal: { duration: 24, easing: [0.5, 0.5, 0.5, 0.5] },
    }),
    // Beyond the token's range, which the theme does not reject.
    _makeMotionExtreme({ name: "tempo-below-its-range", tempo: 0.5 }),
    _makeMotionExtreme({ name: "tempo-above-its-range", tempo: 3 }),
  ].map((extreme) => {
    return [extreme.name, extreme];
  }),
);

/** Every theme name, in table order. */
export const THEME_NAMES: readonly string[] = [...THEMES.keys()];

/** Themes inside every token's range, where each clip must finish. */
export const FINISHING_THEME_NAMES: readonly string[] = THEME_NAMES.filter(
  (name) => {
    return !name.endsWith("its-range");
  },
);

const SOURCES = new Map<string, VideoThemeSource>();

/** The source that draws one preset under one named theme. */
export function getThemeSource({
  themeName,
  presetId,
}: Readonly<{ themeName: string; presetId: string }>): VideoThemeSource {
  const extreme = THEMES.get(themeName);
  if (!extreme) {
    throw new Error(`Unknown theme ${themeName}`);
  }
  const key = `${presetId}:${themeName}`;
  const source =
    SOURCES.get(key) ??
    makeVideoThemeSourceFromStockThemeExtreme({ extreme, presetId });
  SOURCES.set(key, source);
  return source;
}

/** The tokens one preset draws with under one named theme. */
export function getThemeTokens(
  options: Parameters<typeof getThemeSource>[0],
): ResolvedVideoSemantic {
  return makeResolvedVideoThemeFromSource(getThemeSource(options)).semantic;
}

/** The first frame of a theme's fade back to the start of the loop. */
export function getLoopFadeFrame(
  options: Parameters<typeof getThemeSource>[0],
): number {
  return 180 - getThemeTokens(options).motion.loopFade.graphic;
}

/** Whole frames, or steps of a fraction, from one frame through another. */
export function getFrames({
  from,
  to,
  step = 1,
}: Readonly<{ from: number; to: number; step?: number }>): number[] {
  return Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => {
    return from + i * step;
  });
}
