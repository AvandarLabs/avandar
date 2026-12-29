import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { useCallback, useRef } from "react";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { DataExplorerCanvas } from "@/views/DataExplorerApp/DataExplorerCanvas";
import { DataExplorerDrawer } from "@/views/DataExplorerApp/DataExplorerDrawer/DataExplorerDrawer";
import { useDrawerDisclosure } from "@/views/DataExplorerApp/DataExplorerDrawer/useDrawerDisclosure";
import { DataExplorerToolbar } from "@/views/DataExplorerApp/DataExplorerToolbar";
import { GeneratedPromptBanner } from "@/views/DataExplorerApp/GeneratedPromptBanner/GeneratedPromptBanner";
import { ExplorerOpenDatasetModal } from "@/views/DataExplorerApp/OpenDatasetDrawer/ExplorerOpenDatasetModal";
import { QueryExplorerResultsChrome } from "@/views/DataExplorerApp/QueryExplorerResultsChrome";
import { useDataExplorerSession } from "@/views/DataExplorerApp/useDataExplorerSession";
import type { DataExplorerUrlSearch } from "@/views/DataExplorerApp/DataExplorerUrlState";
import type { ReactNode } from "react";

type Props = {
  urlSearch: DataExplorerUrlSearch;
  navigate: (options: {
    search: DataExplorerUrlSearch;
    replace: boolean;
  }) => void;
};

/**
 * The drawer's disclosure, owned here so the canvas can open it too, and the
 * callback that opens it on the chart settings.
 */
function useVizSettingsDrawer(): {
  drawerDisclosure: ReturnType<typeof useDrawerDisclosure>;
  openVizSettings: () => void;
} {
  const drawerDisclosure = useDrawerDisclosure();
  const { onTabChange } = drawerDisclosure;
  const openVizSettings = useCallback(() => {
    onTabChange("visualizations");
  }, [onTabChange]);
  return { drawerDisclosure, openVizSettings };
}

/** Renders data explorer app. */
export function DataExplorerApp({ urlSearch, navigate }: Props): ReactNode {
  const { t } = useLingui();
  const [isOpenModalOpen, openModal] = useDisclosure(false);
  const chartRef = useRef<HTMLDivElement>(null);
  const session = useDataExplorerSession({ urlSearch, navigate });
  const { drawerDisclosure, openVizSettings } = useVizSettingsDrawer();

  return (
    <AppSlate title={t`Data Explorer`}>
      <Stack flex={1} h="100%" gap={0} mih={0}>
        <DataExplorerToolbar
          session={session}
          onReset={session.onReset}
          onOpenDatasetModal={openModal.open}
        />
        <GeneratedPromptBanner />
        <QueryExplorerResultsChrome
          lastQueryError={session.state.lastQueryError}
          sql={session.state.rawSql}
          filters={session.state.query.filters}
        />
        <DataExplorerCanvas
          chartRef={chartRef}
          isLoadingResults={session.isLoadingResults}
          columnCodes={session.columnCodes}
          rawColumns={session.queryResults?.columns}
          chartInput={session.chartInput}
          onOpenVizSettings={openVizSettings}
        />
        <DataExplorerDrawer
          columns={session.queryResultColumns}
          data={session.queryResultData}
          splitColumnName={session.chartInput.splitColumnName}
          chartRef={chartRef}
          disclosure={drawerDisclosure}
        />
      </Stack>
      <ExplorerOpenDatasetModal
        session={session}
        opened={isOpenModalOpen}
        onClose={openModal.close}
      />
    </AppSlate>
  );
}
