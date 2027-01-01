import { Box } from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import { MapViewer } from "@/views/GisApp/MapViewer/MapViewer";
import type { MapGadgetSettings } from "$/models/DataPage/gadgets/MapGadgetDescriptor/MapGadgetDescriptor";
import type { GadgetWidgetProps } from "../../GadgetView.types";
import type { MapViewerCamera } from "@/views/GisApp/MapViewer/MapViewer.types";
import type { ReactNode } from "react";

/** Shows the selected map at the height allocated to its block. */
export function MapGadgetWidget({
  settings,
  data,
}: GadgetWidgetProps<MapGadgetSettings>): ReactNode {
  const { ref, height } = useElementSize();
  return (
    <Box ref={ref} h="100%">
      {settings.mapId ? (
        <MapViewer
          source={data.getMapSource(settings.mapId)}
          display={{
            camera: settings.view as MapViewerCamera,
            heightPx: height,
            showLegend: settings.showLegend,
            isInteractive: settings.isInteractive,
            useOfflineBasemap: true,
          }}
        />
      ) : null}
    </Box>
  );
}
