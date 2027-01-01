import { lazy, Suspense } from "react";
import { PreviewMapFrame } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMap/PreviewMapFrame";
import type { PreviewResult } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewResultFromChainAndCandidate/makePreviewResultFromChainAndCandidate";

type Props = Readonly<{ results: readonly PreviewResult[] }>;

const LazyPreviewMap = lazy(async () => {
  const module =
    await import("@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMap/PreviewMap");
  return { default: module.PreviewMap };
});

/**
 * The preview's map, fetched the first time there is a match to pin. This
 * keeps the map library out of what Data Sources loads to open. An empty
 * frame holds its place meanwhile.
 */
export function PreviewMapLazy({ results }: Props): JSX.Element {
  return (
    <Suspense fallback={<PreviewMapFrame />}>
      <LazyPreviewMap results={results} />
    </Suspense>
  );
}
