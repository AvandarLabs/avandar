import { useLingui } from "@lingui/react/macro";
import { Drawer, Stack } from "@mantine/core";
import css from "@/views/GisApp/export/ExportSheet/ExportSheet.module.css";
import { ExportSheetControls } from "@/views/GisApp/export/ExportSheet/ExportSheetControls";
import { ExportSheetFooterActions } from "@/views/GisApp/export/ExportSheet/ExportSheetFooterActions";
import { ExportSheetPreview } from "@/views/GisApp/export/ExportSheet/ExportSheetPreview/ExportSheetPreview";
import { useExportPdfDownload } from "@/views/GisApp/export/useExportPdfDownload/useExportPdfDownload";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ExportLegendEntry } from "@/views/GisApp/export/composeExportPdf/drawExportLegend/drawExportLegend";
import type { MapSpec } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/MapSpec.types";
import type { ReactNode } from "react";

type Props = {
  opened: boolean;
  onClose: () => void;
  config: AvaMapConfig.T;
  mapName: string;
  workspaceName: string;
  workspaceId: Workspace.Id;
  basemapAttribution: string;
  spec: MapSpec;
  view: AvaMapConfig.ViewState;
  legendEntries: readonly ExportLegendEntry[];
  hasDrawnDisputedFeature: boolean;
  onConfigChange: (update: (config: AvaMapConfig.T) => AvaMapConfig.T) => void;
  onAddToDashboard: () => void;
};

/**
 * Edits and persists the map's `exportLayout`, the furniture the PDF prints,
 * and drives the actual capture-and-compose download.
 *
 * This sheet is the sole editor of `exportLayout`: every field routes its
 * edit through `ExportSheetControls`, which calls
 * `AvaMapConfig.withExportLayout`. The one other writer is
 * `AvaMapConfig.withLayerRemoved`, which clears a feature list whose layer
 * is removed. Download is never gated by anything the sheet checks, because
 * Export snapshots whatever the screen already shows; a failed download
 * leaves the button enabled so the same click can retry. Its footer also
 * hands the map to a dashboard through `onAddToDashboard`.
 */
export function ExportSheet(props: Readonly<Props>): ReactNode {
  const { config, mapName, basemapAttribution } = props;
  const { t } = useLingui();
  const { status, errorMessage, download } = useExportPdfDownload({
    config,
    spec: props.spec,
    view: props.view,
    mapName,
    workspaceName: props.workspaceName,
    workspaceId: props.workspaceId,
    basemapAttribution,
    legendEntries: props.legendEntries,
    hasDrawnDisputedFeature: props.hasDrawnDisputedFeature,
  });

  return (
    <Drawer
      opened={props.opened}
      onClose={props.onClose}
      title={t`Export`}
      position="right"
      size="md"
    >
      <Stack className={css.exportSheetBody} gap="md">
        <ExportSheetPreview
          config={config}
          mapName={mapName}
          basemapAttribution={basemapAttribution}
        />
        <ExportSheetControls
          config={config}
          mapName={mapName}
          basemapAttribution={basemapAttribution}
          onConfigChange={props.onConfigChange}
        />
        <ExportSheetFooterActions
          config={config}
          status={status}
          errorMessage={errorMessage}
          onDownload={download}
          onAddToDashboard={props.onAddToDashboard}
        />
      </Stack>
    </Drawer>
  );
}
