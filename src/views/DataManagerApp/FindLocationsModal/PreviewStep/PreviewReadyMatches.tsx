import { PreviewMapLazy } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMap/PreviewMapLazy";
import { PreviewResultList } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewResultList";
import type { PreviewResult } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewResultFromChainAndCandidate/makePreviewResultFromChainAndCandidate";

type Props = Readonly<{ results: readonly PreviewResult[] }>;

/** What each example matched, and a pin for each one that did. */
export function PreviewReadyMatches({ results }: Props): JSX.Element {
  const hasMatch = results.some((result) => {
    return result.kind === "matched";
  });
  return (
    <>
      <PreviewResultList results={results} />
      {hasMatch ? <PreviewMapLazy results={results} /> : null}
    </>
  );
}
