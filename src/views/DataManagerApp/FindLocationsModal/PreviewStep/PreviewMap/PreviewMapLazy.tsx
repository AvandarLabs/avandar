import { Box } from "@mantine/core";
import { lazy, Suspense } from "react";
import css from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMap/PreviewMap.module.css";
import type { PreviewResult } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/buildPreviewResult/buildPreviewResult";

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
    <Suspense fallback={<Box className={css.frame} />}>
      <LazyPreviewMap results={results} />
    </Suspense>
  );
}
