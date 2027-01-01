import "@/views/GisApp/setUpMapLibre/setUpMapLibre";
import { noop } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useMemo } from "react";
import { makePreviewMapSpecAndBoundsFromResults } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewMapSpecAndBoundsFromResults/makePreviewMapSpecAndBoundsFromResults";
import { PreviewMapFrame } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMap/PreviewMapFrame";
import { MapCanvas } from "@/views/GisApp/MapCanvas/MapCanvas";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { PreviewResult } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewResultFromChainAndCandidate/makePreviewResultFromChainAndCandidate";

type Props = Readonly<{ results: readonly PreviewResult[] }>;

const PREVIEW_BASEMAP: AvaMapConfig.Basemap = {
  type: "builtIn",
  style: "positron",
};

/** Where the camera starts, before it moves to the pins. */
const WORLD_VIEW: AvaMapConfig.ViewState = { center: [0, 0], zoom: 1 };
const PIN_PADDING = { top: 24, right: 24, bottom: 24, left: 24 };
const NO_INTERACTIVE_LAYERS: readonly string[] = [];

/**
 * A small map with one pin per matched example, numbered like the list. It
 * can be moved and zoomed, but nothing on it can be selected or saved.
 */
export function PreviewMap({ results }: Props): JSX.Element {
  const { t } = useLingui();
  const { bounds, spec } = useMemo(() => {
    return makePreviewMapSpecAndBoundsFromResults(results);
  }, [results]);
  const fitBoundsRequest = useMemo(() => {
    return bounds === undefined
      ? undefined
      : { id: 1, bounds, padding: PIN_PADDING };
  }, [bounds]);
  return (
    <PreviewMapFrame ariaLabel={t`Map of the previewed matches`}>
      <MapCanvas
        basemap={PREVIEW_BASEMAP}
        view={WORLD_VIEW}
        spec={spec}
        fitBoundsRequest={fitBoundsRequest}
        interactiveLayerIds={NO_INTERACTIVE_LAYERS}
        onFeatureClick={noop}
      />
    </PreviewMapFrame>
  );
}
