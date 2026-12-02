import { Group } from "@mantine/core";
import { PluginMenuSlot } from "@/lib/plugins/PluginMenuSlot/PluginMenuSlot";
import { DataExplorerExportButton } from "@/views/DataExplorerApp/DataExplorerExportButton";
import { DataExplorerResetAndOpenButtons } from "@/views/DataExplorerApp/DataExplorerResetAndOpenButtons";
import { DataExplorerSaveMenu } from "@/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerSaveMenu";
import type { useDataExplorerSession } from "@/views/DataExplorerApp/useDataExplorerSession";
import type { MantineTheme } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  session: ReturnType<typeof useDataExplorerSession>;
  onReset: () => void;
  onOpenDatasetModal: () => void;
};

const styles = {
  toolbar: (theme: MantineTheme) => {
    return {
      borderBottom: `1px solid ${theme.colors.neutral[2]}`,
      flexShrink: 0,
      zIndex: 2,
    };
  },
};

/** Top action bar for the Data Explorer view. */
export function DataExplorerToolbar(props: Props): ReactNode {
  const { session } = props;
  return (
    <Group
      bg="white"
      py="xs"
      w="100%"
      justify="flex-end"
      px="md"
      pos="relative"
      style={styles.toolbar}
    >
      <PluginMenuSlot
        slotId="dataExplorer.toolbar"
        getContext={session.pluginContext.getContext}
        getDataExplorerBridge={session.pluginBridge}
        facts={session.pluginContext.facts}
      />
      <DataExplorerResetAndOpenButtons
        onReset={props.onReset}
        onOpenDatasetModal={props.onOpenDatasetModal}
      />
      <DataExplorerSaveMenu
        savableSql={session.savableSql}
        queryResultData={session.queryResultData}
        queryResultColumns={session.queryResultColumns}
        dateColumns={session.dateColumns}
        workspaceSlug={session.workspace.slug}
      />
      <DataExplorerExportButton
        data={session.queryResultData}
        isLoading={session.isLoadingResults}
      />
    </Group>
  );
}
