import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { useState } from "react";
import { UninstallContentSection } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/UninstallContentSection";
import { UninstallModalFooter } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/UninstallModalFooter";
import { useRunUninstall } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/useRunUninstall/useRunUninstall";
import { useUninstallContentRows } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/useUninstallContentRows/useUninstallContentRows";
import { useKeepModalOpenWhile } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/useKeepModalOpenWhile";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PluginInstallation } from "$/models/PluginInstallation/PluginInstallation";
import type { UninstallModalCloseReason } from "./UninstallPluginModal";
import type {
  UninstallContentRow,
  UninstallContentRows,
} from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/useUninstallContentRows/useUninstallContentRows";
import { prop } from "@avandar/utils";

type Props = Readonly<{
  pluginName: string;
  pluginId: string;
  installationId: PluginInstallation.Id;
  modalId: string;
  onClose: (reason: UninstallModalCloseReason) => void;
  isWaitingForDependents: boolean;
}>;

/**
 * The confirm button's text: plain, naming how many datasets go too, or
 * saying every dataset is kept when the datasets could not be loaded.
 */
function useConfirmLabel(options: {
  checkedCount: number;
  isKeepingAll: boolean;
}): string {
  const { checkedCount, isKeepingAll } = options;
  const { t } = useLingui();
  if (isKeepingAll) {
    return t`Uninstall and keep all datasets`;
  }
  return checkedCount === 0
    ? t`Uninstall`
    : plural(checkedCount, {
        one: "Uninstall and delete # dataset",
        other: "Uninstall and delete # datasets",
      });
}

/**
 * The ids in `checkedIds`, in the order the rows are listed. A row the admin
 * may no longer delete has no checkbox, so its id is left out even when it
 * was checked earlier. After a failed lookup nothing loaded can be trusted,
 * so no id is returned.
 */
function _listCheckedIdsInRowOrder({
  content,
  checkedIds,
}: {
  content: UninstallContentRows;
  checkedIds: ReadonlySet<Dataset.Id>;
}): Dataset.Id[] {
  if (content.hasFailed || content.isRetrying) {
    return [];
  }
  return content.rows
    .filter((row) => {
      return row.canDelete && checkedIds.has(row.datasetId);
    })
    .map(prop("datasetId"));
}

/**
 * The ids of the datasets checked for deletion, none at first, and a setter
 * that checks or unchecks one.
 */
function useCheckedDatasetIds(): {
  checkedIds: ReadonlySet<Dataset.Id>;
  setIsChecked: (datasetId: Dataset.Id, isChecked: boolean) => void;
} {
  const [checkedIds, setCheckedIds] = useState<ReadonlySet<Dataset.Id>>(
    new Set(),
  );
  const setIsChecked = (datasetId: Dataset.Id, isChecked: boolean): void => {
    setCheckedIds((previousIds) => {
      const updatedIds = new Set(previousIds);
      if (isChecked) {
        updatedIds.add(datasetId);
      } else {
        updatedIds.delete(datasetId);
      }
      return updatedIds;
    });
  };
  return { checkedIds, setIsChecked };
}

/**
 * Runs the uninstall for the modal and keeps the modal open while it runs.
 * It closes the modal as uninstalled when the run finishes.
 */
function useModalUninstaller({
  props,
  rows,
}: {
  props: Props;
  rows: readonly UninstallContentRow[];
}): ReturnType<typeof useRunUninstall> {
  const uninstaller = useRunUninstall({
    pluginName: props.pluginName,
    installationId: props.installationId,
    rows,
    onDone: () => {
      props.onClose("uninstalled");
    },
  });
  useKeepModalOpenWhile(uninstaller.isRunning, props.modalId);
  return uninstaller;
}

/** The rows, the buttons and the running state of the uninstall dialog. */
export function UninstallModalBody(props: Props): JSX.Element {
  const { t } = useLingui();
  const content = useUninstallContentRows(props.pluginId);
  const { checkedIds, setIsChecked } = useCheckedDatasetIds();
  const uninstaller = useModalUninstaller({ props, rows: content.rows });
  const datasetIdsToDelete = _listCheckedIdsInRowOrder({ content, checkedIds });
  const confirmLabel = useConfirmLabel({
    checkedCount: datasetIdsToDelete.length,
    isKeepingAll: content.hasFailed || content.isRetrying,
  });
  return (
    <Stack gap="md">
      <Text size="sm">{t`Its features are removed from this workspace.`}</Text>
      <UninstallContentSection
        content={content}
        installationId={props.installationId}
        checkedIds={checkedIds}
        isDisabled={uninstaller.isRunning}
        onIsCheckedChange={setIsChecked}
      />
      <UninstallModalFooter
        confirmLabel={confirmLabel}
        isRunning={uninstaller.isRunning}
        isLoading={content.isLoading || props.isWaitingForDependents}
        onCancel={() => {
          props.onClose("cancelled");
        }}
        onConfirm={() => {
          void uninstaller.run(datasetIdsToDelete);
        }}
      />
    </Stack>
  );
}
