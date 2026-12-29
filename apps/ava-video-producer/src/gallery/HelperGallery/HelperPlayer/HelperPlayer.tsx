import { type ReactNode } from "react";
import { useGateAcknowledgement } from "../../../showcase/GatedLiveFilm/useGateAcknowledgement/useGateAcknowledgement";
import { useDocumentFontReadiness } from "../../../textMetrics/loading/useDocumentFontReadiness";
import { HelperPlayerStage } from "./HelperPlayerStage";
import { useHelperFilmTheme } from "./useHelperFilmTheme";
import type { Film } from "../../../showcase/showcase.types";
import type { FilmTextFitIssue } from "../../../showcase/textFit/filmTextFit.types";

type Props = {
  film: Extract<Film, { kind: "helper" }>;
};

const EMPTY_FIT_ISSUES: FilmTextFitIssue[] = [];

/**
 * The live player for a helper preview: a looping Remotion player with
 * frame controls, autoplaying unless the viewer prefers reduced motion. It
 * acknowledges posted themes through the shared gate acknowledgement once
 * the host's font set is ready. Helpers have no text fit check.
 */
export function HelperPlayer({ film }: Readonly<Props>): ReactNode {
  const { theme, themeHash, requestKey } = useHelperFilmTheme(film);
  const readiness = useDocumentFontReadiness();
  useGateAcknowledgement({
    filmId: film.id,
    themeHash,
    requestKey,
    fitOk: true,
    fitIssues: EMPTY_FIT_ISSUES,
    fontStatus: readiness.status,
    shouldPostToParent: true,
  });
  return (
    <div className="liveFilm">
      <HelperPlayerStage film={film} theme={theme} readiness={readiness} />
    </div>
  );
}
