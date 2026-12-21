import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import css from "@/views/GisApp/GisApp.module.css";
import { GisAppMapShell } from "@/views/GisApp/GisAppMapShell";
import { useConfirmLeavingFailedMapSave } from "@/views/GisApp/useConfirmLeavingFailedMapSave/useConfirmLeavingFailedMapSave";
import { useGisApp } from "@/views/GisApp/useGisApp/useGisApp";
import { useRequestSpatialExtension } from "@/views/GisApp/useRequestSpatialExtension/useRequestSpatialExtension";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import "@/views/GisApp/setUpMapLibre/setUpMapLibre";
import type { ReactNode } from "react";

type Props = {
  avaMap: AvaMap.T;
  /** The salt that displaces the map's jittered points. */
  jitterSalt: string;
};

/** Coordinates the editable map state with the GIS application shell. */
export function GisApp({ avaMap, jitterSalt }: Props): ReactNode {
  const app = useGisApp(avaMap, jitterSalt);
  useConfirmLeavingFailedMapSave(app.saveStatus);
  // Starts the Spatial fetch as the map opens rather than when the geometry
  // picker first renders. DuckDB loads Spatial only when something asks, so
  // this screen has to ask. The extension is ~6MB over the wire (~22MB
  // decompressed) so it's best to start loading when the GIS app loads,
  // instead of waiting until the user first attempts to add a layer which
  // would leave the layer picker controls disabled while the extension loads.
  //
  // This is the only place in the GIS view that asks for the extension, and
  // everything downstream reads the capability without asking:
  // `useMapLayersData` gates spatial layer queries on it, the geometry picker
  // gates its spatial bindings on it, and the Area and Buffer map tools gate
  // themselves on it. Removing this line leaves all four waiting on "loading"
  // forever, and none of them would look wrong.
  useRequestSpatialExtension();

  return (
    <AppSlate containerProps={{ className: css.canvas }}>
      <GisAppMapShell app={app} />
    </AppSlate>
  );
}
