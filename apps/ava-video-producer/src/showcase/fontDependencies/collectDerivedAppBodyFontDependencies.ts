/**
 * Collects derived `appBody` weight and tabular-figure font dependencies for
 * fixed compositions and helper previews.
 */
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  type FontRegistryInputs,
  getFontDependenciesFromTypeStyle,
} from "../../videoTheme/VideoThemeHashes/typographyDependencyHelpers";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { CollectedFontDependencies } from "./shotFontDependencyHelpers";

/** Fixed or helper film discriminator for derived `appBody` roles. */
export type FixedOrHelperFilm =
  | { kind: "helper"; helper: string }
  | { kind: "title-study" | "motion-lab" };

type DerivedAppBodyVariant = {
  scopePath: string;
  fontWeight: number;
  letterSpacing?: number;
  fontVariantNumeric?: "tabular-nums";
};

const EMPTY_COLLECTED: CollectedFontDependencies = { bindings: [], assets: [] };

function _getDerivedAppBodyVariants(
  film: Readonly<FixedOrHelperFilm>,
  theme: ReturnType<typeof makeResolvedVideoThemeFromSource>,
): DerivedAppBodyVariant[] {
  const { fontWeight, letterSpacing } = theme.atomic;
  if (film.kind === "motion-lab") {
    return [
      {
        scopePath: "composition:motion-lab:counter",
        fontWeight: fontWeight.semibold,
        letterSpacing: letterSpacing.largeCounter,
        fontVariantNumeric: "tabular-nums",
      },
    ];
  }
  if (film.kind !== "helper") {
    return [];
  }
  const tabular =
    film.helper === "count-to"
      ? ({ fontVariantNumeric: "tabular-nums" } as const)
      : {};
  return [
    {
      scopePath: `helper:${film.helper}:semibold`,
      fontWeight: fontWeight.semibold,
      ...tabular,
    },
    { scopePath: `helper:${film.helper}:bold`, fontWeight: fontWeight.bold },
  ];
}

/** Collects derived `appBody` weight/figure variants for fixed/helper films. */
export function collectDerivedAppBodyFontDependencies(
  options: Readonly<
    FontRegistryInputs & {
      source: VideoThemeSource;
      film: Readonly<FixedOrHelperFilm>;
    }
  >,
): CollectedFontDependencies {
  const { source, film, registry, curatedInstances } = options;
  if (film.kind === "title-study") {
    return EMPTY_COLLECTED;
  }
  const theme = makeResolvedVideoThemeFromSource(source);
  const overrideIds = source.scope?.overrideIds ?? [];
  const results = _getDerivedAppBodyVariants(film, theme).map(
    ({ scopePath, ...overrides }) => {
      return getFontDependenciesFromTypeStyle({
        role: { ...theme.semantic.text.stage.appBody, ...overrides },
        rolePath: "text.stage.appBody",
        scopePath,
        overrideIds,
        registry,
        curatedInstances,
      });
    },
  );
  return {
    bindings: results.map((result) => {
      return result.binding;
    }),
    assets: results.flatMap((result) => {
      return result.assets;
    }),
  };
}
