import { ContinuityThemePlans } from "../../../src/continuity/ContinuityThemePlans/ContinuityThemePlans";
import { getStoryboardTextFitReport } from "../../../src/showcase/textFit/getStoryboardTextFitReport";
import { TextFitPreflightError } from "../../../src/showcase/textFit/TextFitPreflightError";
import { makeCaptionFilesFromPlan } from "../../lib/planHelpers/makeCaptionFilesFromPlan";
import type { Film } from "../../../src/showcase/showcase.types";
import type { FilmTextFitReport } from "../../../src/showcase/textFit/filmTextFit.types";

type CaptionFilm = Pick<Film, "id" | "plan" | "theme"> & {
  showCaptions?: boolean;
};

type CaptionLoader<FilmValue extends CaptionFilm> = (
  options: Readonly<{
    id: string;
    rawOptions?: Readonly<Record<string, unknown>>;
  }>,
) => Promise<FilmValue>;

type FailedCaptionStatus =
  | Readonly<{ status: 400; report?: FilmTextFitReport }>
  | Readonly<{ status: 404 }>;

/**
 * A caption download's film, files, and fitted text report, or the status to
 * answer with instead.
 */
export type CaptionFilesResult<FilmValue extends CaptionFilm> =
  | Readonly<{
      status: 200;
      film: FilmValue;
      files: ReturnType<typeof makeCaptionFilesFromPlan>;
      fitReport: FilmTextFitReport;
    }>
  | FailedCaptionStatus;

async function _statusOfFailedLoad({
  id,
  error,
  load,
}: Readonly<{
  id: string;
  error: unknown;
  load: CaptionLoader<CaptionFilm>;
}>): Promise<FailedCaptionStatus> {
  if (error instanceof TextFitPreflightError) {
    return { status: 400, report: error.report };
  }
  const isKnownFilm = await load({ id }).then(
    () => {
      return true;
    },
    () => {
      return false;
    },
  );
  console.error(
    isKnownFilm
      ? "Invalid caption download options:"
      : "Unknown caption download film:",
    error,
  );
  return isKnownFilm ? { status: 400 } : { status: 404 };
}

async function _loadCaptionFilm<FilmValue extends CaptionFilm>(
  request: Readonly<{
    id: string;
    options: Readonly<Record<string, unknown>> | undefined;
    load: CaptionLoader<FilmValue>;
  }>,
): Promise<{ film: FilmValue } | FailedCaptionStatus> {
  try {
    return {
      film: await request.load({
        id: request.id,
        rawOptions: request.options ?? {},
      }),
    };
  } catch (error) {
    return _statusOfFailedLoad({
      id: request.id,
      error,
      load: request.load,
    });
  }
}

/**
 * The transcript and caption files for a film loaded with the same options
 * an export sends, `theme: { id, patch }` included, so caption timing
 * follows the camera tokens the MP4 renders with and text fit matches export
 * preflight. A film that fails preflight or options is a bad request (400);
 * one that never loads, or has no plan, is not found (404).
 */
export async function makeCaptionFilesFromRequest<
  FilmValue extends CaptionFilm,
>(
  request: Readonly<{
    id: string;
    options: Readonly<Record<string, unknown>> | undefined;
    load: CaptionLoader<FilmValue>;
  }>,
): Promise<CaptionFilesResult<FilmValue>> {
  const loaded = await _loadCaptionFilm(request);
  if ("status" in loaded) {
    return loaded;
  }
  const { film } = loaded;
  if (!film.plan) {
    return { status: 404 };
  }
  const fitReport = getStoryboardTextFitReport({
    plan: film.plan,
    theme: film.theme,
    showCaptions: film.showCaptions ?? film.plan.captions,
    item: film.id,
    overrideIds: [film.id],
  });
  if (!fitReport.ok) {
    return { status: 400, report: fitReport };
  }
  const plan = ContinuityThemePlans.fromVideoThemeSnapshot({
    plan: film.plan,
    snapshot: film.theme,
    overrideIds: [film.id],
  });
  return {
    status: 200,
    film,
    files: makeCaptionFilesFromPlan(plan),
    fitReport,
  };
}
