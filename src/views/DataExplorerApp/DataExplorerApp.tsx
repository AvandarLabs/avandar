import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { useRef } from "react";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { DataExplorerCanvas } from "@/views/DataExplorerApp/DataExplorerCanvas";
import { DataExplorerDrawer } from "@/views/DataExplorerApp/DataExplorerDrawer/DataExplorerDrawer";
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

/** Renders data explorer app. */
export function DataExplorerApp({ urlSearch, navigate }: Props): ReactNode {
  const { t } = useLingui();
  const [isOpenModalOpen, openModal] = useDisclosure(false);
  const chartRef = useRef<HTMLDivElement>(null);
  const session = useDataExplorerSession({ urlSearch, navigate });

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
        />
        <DataExplorerDrawer
          columns={session.queryResultColumns}
          data={session.queryResultData}
          splitColumnName={session.chartInput.splitColumnName}
          chartRef={chartRef}
        />
      </Stack>
      <OpenDatasetModal
        opened={isOpenModalOpen}
        onClose={openModal.close}
        onOpen={(info, rawSql) => {
          session.onOpenDataset(info, rawSql);
          openModal.close();
        }}
      />
    </AppSlate>
  );
}
