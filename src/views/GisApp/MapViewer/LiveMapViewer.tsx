import { useMemo } from "react";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { resolveRenderJitterSalt } from "@/views/GisApp/layers/resolveRenderJitterSalt/resolveRenderJitterSalt";
import { LiveMapViewerContent } from "@/views/GisApp/MapViewer/LiveMapViewerContent";
import { MapViewerState } from "@/views/GisApp/MapViewer/MapViewerState";
import type {
  LiveMapViewerResult,
  MapViewerDisplay,
  MapViewerSource,
} from "@/views/GisApp/MapViewer/MapViewer.types";
import type { ReactNode } from "react";

type Props = {
  source: Extract<MapViewerSource, { type: "live" }>;
} & (
  | { display: MapViewerDisplay }
  | { render: (result: LiveMapViewerResult) => ReactNode }
);

/**
 * Resolves a live map with the viewer's own access. RLS makes a restricted
 * map and a deleted one look the same, so both show no-access, as does a map
 * from another workspace. Nothing is drawn until the map's salt is known, so
 * displaced points never move once they appear. A surrounding frame can
 * render in step with the viewer's access decision.
 */
export function LiveMapViewer(props: Readonly<Props>): ReactNode {
  const { source } = props;
  const [avaMap, isLoadingMap] = AvaMapClient.useGetById({ id: source.mapId });
  const [mapJitterSalt, isLoadingSalt] = AvaMapClient.useGetJitterSalt({
    mapId: source.mapId,
  });
  const jitterSalt = useMemo(() => {
    return resolveRenderJitterSalt(mapJitterSalt);
  }, [mapJitterSalt]);
  const renderResult =
    "render" in props
      ? props.render
      : (result: LiveMapViewerResult) => {
          return result.kind === "ready" ? (
            result.draw(props.display)
          ) : (
            <MapViewerState kind={result.kind} heightPx={props.display.heightPx} />
          );
        };
  if (isLoadingMap || isLoadingSalt) {
    return renderResult({ kind: "loading" });
  }
  if (
    !avaMap ||
    avaMap.id !== source.mapId ||
    avaMap.workspaceId !== source.workspaceId
  ) {
    return renderResult({ kind: "noAccess" });
  }
  return (
    <LiveMapViewerContent
      avaMap={avaMap}
      jitterSalt={jitterSalt}
      render={renderResult}
    />
  );
}
