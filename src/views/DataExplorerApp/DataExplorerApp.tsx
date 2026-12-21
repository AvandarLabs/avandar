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
import { OpenDatasetModal } from "@/views/DataExplorerApp/OpenDatasetDrawer/OpenDatasetModal";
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

function useDataExplorerControls({ urlSearch, navigate }: Readonly<Props>) {
  const [isOpenModalOpen, openModal] = useDisclosure(false);
  const drawerDisclosure = useDrawerDisclosure();
  const { onTabChange } = drawerDisclosure;
  const session = useDataExplorerSession({ urlSearch, navigate });
  const onOpenVizSettings = useCallback(() => {
    onTabChange("visualizations");
  }, [onTabChange]);
  const onOpenDataset = useCallback(
    (info: Parameters<typeof session.onOpenDataset>[0], rawSql: string) => {
      session.onOpenDataset(info, rawSql);
      openModal.close();
    },
    [session, openModal],
  );
  return {
    isOpenModalOpen,
    openModal,
    drawerDisclosure,
    session,
    onOpenVizSettings,
    onOpenDataset,
  };
}

/** Renders data explorer app. */
export function DataExplorerApp({ urlSearch, navigate }: Props): ReactNode {
  const { t } = useLingui();
  const controls = useDataExplorerControls({ urlSearch, navigate });
  const { session } = controls;
  const chartRef = useRef<HTMLDivElement>(null);

  return (
    <AppSlate title={t`Data Explorer`}>
      <Stack flex={1} h="100%" gap={0} mih={0}>
        <DataExplorerToolbar
          session={session}
          onReset={session.onReset}
          onOpenDatasetModal={controls.openModal.open}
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
          onOpenVizSettings={controls.onOpenVizSettings}
        />
        <DataExplorerDrawer
          columns={session.queryResultColumns}
          data={session.queryResultData}
          splitColumnName={session.chartInput.splitColumnName}
          chartRef={chartRef}
          disclosure={controls.drawerDisclosure}
        />
      </Stack>
      <OpenDatasetModal
        opened={controls.isOpenModalOpen}
        onClose={controls.openModal.close}
        onOpen={controls.onOpenDataset}
      />
    </AppSlate>
  );
}
