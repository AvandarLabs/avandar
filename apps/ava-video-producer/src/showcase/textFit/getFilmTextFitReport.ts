import { getFontDependenciesFromFilm } from "../fontDependencies/getFontDependenciesFromFilm/getFontDependenciesFromFilm";
import { getStockRequestTextFitReport } from "./getStockRequestTextFitReport";
import { getStoryboardTextFitReport } from "./getStoryboardTextFitReport";
import type {
  FilmTextFitOptions,
  FilmTextFitReport,
} from "./filmTextFit.types";

/**
 * Computes the unified pure themed text-fit report for any showcase `Film`
 * using the same themed plan, resolved scopes, normalized stock props, canvas,
 * and font dependency signature as playback and export rendering.
 */
export function getFilmTextFitReport(
  options: Readonly<FilmTextFitOptions>,
): FilmTextFitReport {
  const { film, revision = "0" } = options;
  const dependencies = getFontDependenciesFromFilm(film);
  if (film.kind === "stock") {
    return {
      ...getStockRequestTextFitReport({
        request: film,
        theme: film.theme,
        revision,
        frameCoverage: options.frameCoverage,
        item: film.id,
        overrideIds: [film.id],
      }),
      filmFontSignature: dependencies.filmFontSignature,
    };
  }
  if (film.kind === "storyboard" && film.plan) {
    return {
      ...getStoryboardTextFitReport({
        plan: film.plan,
        theme: film.theme,
        revision,
        frameCoverage: options.frameCoverage,
        showCaptions: film.showCaptions,
        item: film.id,
        overrideIds: [film.id],
      }),
      filmFontSignature: dependencies.filmFontSignature,
    };
  }
  return {
    frameCoverage: options.frameCoverage ?? "sampled",
    ok: true,
    revision,
    item: film.id,
    filmFontSignature: dependencies.filmFontSignature,
    captionBand: 0,
    captions: [],
    layouts: {},
    issues: [],
  };
}
