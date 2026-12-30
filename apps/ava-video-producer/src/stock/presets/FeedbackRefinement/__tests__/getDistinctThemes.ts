import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { PresetStage } from "../../PrivateCaseConversation/__tests__/makePresetStage";

/**
 * One of a stage's themes for each distinct value read from them, the first
 * theme first. Use it to skip themes that cannot change what a test checks,
 * for example those that only differ in color when a test reads cue frames.
 */
function _getDistinctThemes({
  stage: { themeNames, getTheme },
  read,
}: Readonly<{
  stage: Pick<PresetStage<never>, "themeNames" | "getTheme">;
  read: (theme: ResolvedVideoTheme) => unknown;
}>): string[] {
  const values = themeNames.map((name) => {
    return JSON.stringify(read(getTheme(name)));
  });
  return themeNames.filter((_name, index) => {
    return values.indexOf(values[index]) === index;
  });
}

/** One theme for every way the stage's themes can time a preset. */
export function getTimingThemesFromStage(
  stage: Pick<PresetStage<never>, "themeNames" | "getTheme">,
): string[] {
  return _getDistinctThemes({
    stage,
    read: ({ semantic }) => {
      return semantic.motion;
    },
  });
}

/** One theme for every way the stage's themes can paint a settled frame. */
export function getPaintThemesFromStage(
  stage: Pick<PresetStage<never>, "themeNames" | "getTheme">,
): string[] {
  return _getDistinctThemes({
    stage,
    read: ({ semantic, atomic }) => {
      return { semantic: { ...semantic, motion: undefined }, atomic };
    },
  });
}
