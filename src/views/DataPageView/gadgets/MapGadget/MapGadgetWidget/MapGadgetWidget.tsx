import { Box } from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import { useContext } from "react";
import { MapViewer } from "@/views/GisApp/MapViewer/MapViewer";
import { MapGadgetDrawingContext } from "../MapGadgetDrawingContext";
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
  const drawMap = useContext(MapGadgetDrawingContext);
  const display = {
    camera: settings.view as MapViewerCamera,
    heightPx: height,
    showLegend: settings.showLegend,
    isInteractive: settings.isInteractive,
  };
  return (
    <Box ref={ref} h="100%">
      {drawMap ? (
        drawMap(display)
      ) : settings.mapId ? (
        <MapViewer
          source={data.getMapSource(settings.mapId)}
          display={display}
        />
      ) : null}
    </Box>
  );
}
