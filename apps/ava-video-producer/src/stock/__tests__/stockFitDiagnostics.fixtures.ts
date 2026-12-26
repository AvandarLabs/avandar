import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { FilmTextFitReport } from "../../showcase/textFit/filmTextFit.types";
import type {
  VideoThemePatch,
  VideoThemeSource,
} from "../../videoTheme/videoTheme.types";
import type { StockRequest } from "../contracts/StockContract.types";

/** A stock request and the built-in theme and patches it is checked under. */
export type StockFitWitness = Readonly<{
  request: StockRequest;
  themeId: string;
  patches: readonly VideoThemePatch[];
}>;

/** A witness's preflight report and the theme source its drawing uses. */
export type PreparedStockFitWitness = {
  report: FilmTextFitReport;
  source: VideoThemeSource;
};

/** Resolves a witness's preflight report and the source drawing uses. */
export function prepareStockFitWitness(
  witness: StockFitWitness,
): PreparedStockFitWitness {
  const overrideIds = [witness.request.preset];
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: witness.themeId,
    patches: witness.patches,
  });
  return {
    report: getStockRequestTextFitReport({
      request: witness.request,
      theme,
      overrideIds,
    }),
    source: VideoThemeSnapshots.toSource({ snapshot: theme, overrideIds }),
  };
}

/** A theme patch that sets the graphic's accent colour. */
export function createAccentPatch(accent: string): VideoThemePatch {
  return { other: { video: { semantic: { color: { accent } } } } };
}

/** The slot, input field and reason of every issue in a report. */
export function getIssueSummaries(
  report: Readonly<FilmTextFitReport>,
): Array<{ slotId: string; field: string; reason: string }> {
  return report.issues.map(({ slotId, field, reason }) => {
    return { slotId, field, reason };
  });
}
