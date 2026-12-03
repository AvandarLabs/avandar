import { getFontDependenciesFromFilmWithRegistry } from "../filmFontDependencyHelpers";
import type { FontDependencies } from "../../../videoTheme/typographyDependencies.types";
import type { Film } from "../../showcase.types";

/**
 * Derives the exact local font assets, scoped role bindings, instance digests,
 * and synchronous `filmFontSignature` required to render or deliver `film`.
 *
 * Traverses the same effective ordered `overrideIds`, themed continuity plan,
 * caption toggle, nested stock scopes, fixed compositions, and helper roles as
 * drawing, excluding `classic-validation` stock slots.
 */
export function getFontDependenciesFromFilm(
  film: Readonly<Film>,
): FontDependencies {
  return getFontDependenciesFromFilmWithRegistry({ film });
}
