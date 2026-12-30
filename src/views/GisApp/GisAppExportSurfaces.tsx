import { prop } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { ExportSheet } from "@/views/GisApp/export/ExportSheet/ExportSheet";
import { getExportLegendEntries } from "@/views/GisApp/export/getExportLegendEntries/getExportLegendEntries";
import { GisAppAddToDashboardModal } from "@/views/GisApp/GisAppAddToDashboardModal";
import { useBasemapAttribution } from "@/views/GisApp/useBasemapAttribution";
import type { GisAppState } from "@/views/GisApp/useGisApp/useGisApp";
import type { ReactNode } from "react";

type Props = {
  app: GisAppState;
  isExportOpen: boolean;
  setIsExportOpen: (isOpen: boolean) => void;
};

function useExportLegendLabels() {
  const { t } = useLingui();
  return {
    heatmapLowLabel: t`Low`,
    heatmapHighLabel: t`High`,
    otherLabel: t`Other`,
    noDataLabel: t`Not reported`,
    suppressedLabel: t`Suppressed`,
  };
}

/**
 * The export sheet, and the "Add to dashboard" modal its footer opens in
 * its place.
 */
export function GisAppExportSurfaces(props: Readonly<Props>): ReactNode {
  const { app, isExportOpen, setIsExportOpen } = props;
  const exportLegendLabels = useExportLegendLabels();
  const workspace = useCurrentWorkspace();
  const basemapAttribution = useBasemapAttribution(app.mapConfig.basemap);
  const [isAddToDashboardOpen, setIsAddToDashboardOpen] = useState(false);
  return (
    <>
      <ExportSheet
        opened={isExportOpen}
        onClose={() => {
          setIsExportOpen(false);
        }}
        config={app.mapConfig}
        mapName={app.name}
        workspaceName={workspace.name}
        workspaceId={app.avaMap.workspaceId}
        basemapAttribution={basemapAttribution}
        spec={app.spec}
        view={app.mapConfig.view}
        legendEntries={getExportLegendEntries({
          layers: app.rows.filter(prop("isVisible")),
          labels: exportLegendLabels,
        })}
        hasDrawnDisputedFeature={app.hasDrawnDisputedFeature}
        onConfigChange={app.updateConfig}
        onAddToDashboard={() => {
          setIsExportOpen(false);
          setIsAddToDashboardOpen(true);
        }}
      />
      <GisAppAddToDashboardModal
        mapId={app.avaMap.id}
        opened={isAddToDashboardOpen}
        onClose={() => {
          setIsAddToDashboardOpen(false);
        }}
      />
    </>
  );
}
