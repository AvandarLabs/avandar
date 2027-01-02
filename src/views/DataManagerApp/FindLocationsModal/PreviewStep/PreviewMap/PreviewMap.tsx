import "@/views/GisApp/setUpMapLibre/setUpMapLibre";
import { noop } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useCallback, useMemo, useState } from "react";
import { makePreviewMapSpecAndBoundsFromResults } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewMapSpecAndBoundsFromResults/makePreviewMapSpecAndBoundsFromResults";
import { makePreviewMapViewFromBounds } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewMapViewFromBounds/makePreviewMapViewFromBounds";
import { PreviewMapFrame } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMap/PreviewMapFrame";
import { MapCanvas } from "@/views/GisApp/MapCanvas/MapCanvas";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { PreviewResult } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewResultFromChainAndCandidate/makePreviewResultFromChainAndCandidate";

type Props = Readonly<{ results: readonly PreviewResult[] }>;

const PREVIEW_BASEMAP: AvaMapConfig.Basemap = {
  type: "builtIn",
  style: "positron",
};

const PIN_PADDING = 24;
const NO_INTERACTIVE_LAYERS: readonly string[] = [];

/**
 * A small map with one pin per matched example, numbered like the list. It
 * can be moved and zoomed, but nothing on it can be selected or saved.
 *
 * The camera is worked out from the frame's size and given to the map as its
 * view. The canvas returns to its view once its style loads, so a separate
 * request to fit the pins would be undone.
 */
export function PreviewMap({ results }: Props): JSX.Element {
  const { t } = useLingui();
  const [size, setSize] = useState<{ width: number; height: number }>();
  const measureFrame = useCallback((frame: HTMLDivElement | null) => {
    if (frame) {
      setSize({ width: frame.clientWidth, height: frame.clientHeight });
    }
  }, []);
  const { bounds, spec } = useMemo(() => {
    return makePreviewMapSpecAndBoundsFromResults(results);
  }, [results]);
  const view = useMemo(() => {
    return size === undefined
      ? undefined
      : makePreviewMapViewFromBounds({
          bounds,
          padding: PIN_PADDING,
          ...size,
        });
  }, [bounds, size]);
  return (
    <PreviewMapFrame
      ref={measureFrame}
      ariaLabel={t`Map of the previewed matches`}
    >
      {view === undefined ? null : (
        <MapCanvas
          basemap={PREVIEW_BASEMAP}
          view={view}
          spec={spec}
          fitBoundsRequest={undefined}
          interactiveLayerIds={NO_INTERACTIVE_LAYERS}
          onFeatureClick={noop}
        />
      )}
    </PreviewMapFrame>
  );
}
