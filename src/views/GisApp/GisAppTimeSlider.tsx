import { MapTimeSlider } from "@/views/GisApp/shell/MapTimeSlider/MapTimeSlider";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";
import type { ReactNode } from "react";

type Props = {
  app: GisAppState;
};

/** Time slider bound to the active GIS map's temporal layers. */
export function GisAppTimeSlider({ app }: Readonly<Props>): ReactNode {
  return (
    <MapTimeSlider
      layers={app.mapConfig.layers}
      timeRange={app.mapConfig.timeRange}
      updateConfig={app.updateConfig}
      workspaceId={app.avaMap.workspaceId}
    />
  );
}
