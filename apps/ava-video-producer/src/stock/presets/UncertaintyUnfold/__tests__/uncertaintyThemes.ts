import { makeVideoThemeSourceFromStockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { makeResolvedVideoThemeFromSource } from "../../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  FINISHING_THEME_NAMES as SHARED_FINISHING_THEME_NAMES,
  getThemeSource,
  THEME_NAMES as SHARED_THEME_NAMES,
} from "../../RevisionRestore/__tests__/themeStage";
import type {
  ResolvedVideoSemantic,
  VideoThemeSource,
} from "../../../../videoTheme/videoTheme.types";

const PRESET_ID = "uncertainty-unfold";

function _makeMotionSource({
  name,
  ...motion
}: Readonly<{ name: string } & Record<string, unknown>>): VideoThemeSource {
  return makeVideoThemeSourceFromStockThemeExtreme({
    extreme: {
      name,
      themeId: "classic",
      patches: [{ other: { video: { semantic: { motion } } } }],
    },
    presetId: PRESET_ID,
  });
}

/** Themes that stretch a fade, or bend a move, more than the shared ones. */
const OWN_SOURCES: ReadonlyMap<string, VideoThemeSource> = new Map(
  [
    {
      name: "slowest-reveal",
      tempo: 0.8,
      reveal: { duration: 60, easing: [0.5, 0.5, 0.5, 0.5] },
      loopFade: { graphic: 30 },
    },
    {
      // Travel dips before it sets out, and the reveal runs back on its way.
      name: "dipping-curves",
      travel: { easing: [0.6, -0.28, 0.735, 0.045] },
      reveal: { duration: 12, easing: [0.25, 2, 0.75, -1] },
    },
  ].map((theme) => {
    return [theme.name, _makeMotionSource(theme)];
  }),
);

/** Every theme name, the shared ones first. */
export const THEME_NAMES: readonly string[] = [
  ...SHARED_THEME_NAMES,
  ...OWN_SOURCES.keys(),
];

/** Themes inside every token's range, where the clip must finish. */
export const FINISHING_THEME_NAMES: readonly string[] = [
  ...SHARED_FINISHING_THEME_NAMES,
  ...OWN_SOURCES.keys(),
];

/** The source that draws the preset under one named theme. */
export function getUncertaintyThemeSource(themeName: string): VideoThemeSource {
  return (
    OWN_SOURCES.get(themeName) ??
    getThemeSource({ themeName, presetId: PRESET_ID })
  );
}

/** The motion tokens the preset moves with under one named theme. */
export function getUncertaintyMotionTokens(
  themeName: string,
): ResolvedVideoSemantic["motion"] {
  return makeResolvedVideoThemeFromSource(getUncertaintyThemeSource(themeName))
    .semantic.motion;
}
