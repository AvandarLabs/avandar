import { getStockRequestTextFitReport } from "./getStockRequestTextFitReport";
import { getStoryboardTextFitReport } from "./getStoryboardTextFitReport";
import type {
  FilmTextFitOptions,
  FilmTextFitReport,
} from "./filmTextFit.types";

/**
 * Computes the unified pure themed text-fit report for any showcase `Film`
 * using the same themed plan, resolved scopes, normalized stock props and
 * canvas as playback and export rendering.
 */
export function getFilmTextFitReport(
  options: Readonly<FilmTextFitOptions>,
): FilmTextFitReport {
  const { film, frameCoverage } = options;
  if (film.kind === "stock") {
    return getStockRequestTextFitReport({
      request: film,
      theme: film.theme,
      frameCoverage,
      item: film.id,
      overrideIds: [film.id],
    });
  }
  if (film.kind === "storyboard" && film.plan) {
    return getStoryboardTextFitReport({
      plan: film.plan,
      theme: film.theme,
      frameCoverage,
      showCaptions: film.showCaptions,
      item: film.id,
      overrideIds: [film.id],
    });
  }
  return {
    frameCoverage: frameCoverage ?? "sampled",
    ok: true,
    item: film.id,
    captionBand: 0,
    captions: [],
    layouts: {},
    issues: [],
  };
}
