import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { PluginContentImportClient } from "@/clients/plugins/PluginContentImportClient/PluginContentImportClient";
import { PluginDataSlotBindingClient } from "@/clients/plugins/PluginDataSlotBindingClient/PluginDataSlotBindingClient";
import { PluginInstallationClient } from "@/clients/plugins/PluginInstallationClient/PluginInstallationClient";
import { Logger } from "@/utils/Logger";
import {
  notifyError,
  notifySuccess,
  notifyWarning,
} from "@/utils/notifications/notify";
import { uninstallPluginAndDeleteDatasets } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/uninstallPluginAndDeleteDatasets/uninstallPluginAndDeleteDatasets";
import { UninstallPluginError } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/uninstallPluginAndDeleteDatasets/UninstallPluginError";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PluginInstallation } from "$/models/PluginInstallation/PluginInstallation";
import type { UninstallContentRow } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/useUninstallContentRows/useUninstallContentRows";
import type { QueryClient } from "@tanstack/react-query";

/** What an uninstall did, as the notification needs it. */
type UninstallSummary = {
  deletedCount: number;

  /** The names of the chosen datasets the user may not delete. */
  refusedNames: string[];

  /** The names of the chosen datasets whose delete did not finish. */
  incompleteNames: string[];

  /** The names of the chosen datasets that could not be read first. */
  unreadNames: string[];
};

/** Lists the names of the rows whose dataset id is in `datasetIds`. */
function _listRowNames(
  options: Readonly<{
    rows: readonly UninstallContentRow[];
    datasetIds: readonly Dataset.Id[];
  }>,
): string[] {
  return options.rows
    .filter((row) => {
      return options.datasetIds.includes(row.datasetId);
    })
    .map((row) => {
      return row.name;
    });
}

/**
 * Refreshes every list an uninstall can change, such as Data Sources, and
 * resolves once the lists on screen have reloaded. The modal closes after
 * that, so the plugin's card has already lost its Uninstall button when
 * focus moves back to it.
 */
async function _invalidateUninstallQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all(
    [
      PluginInstallationClient.QueryKeys.getAll(),
      PluginContentImportClient.QueryKeys.getAll(),
      PluginDataSlotBindingClient.QueryKeys.getAll(),
      DatasetClient.QueryKeys.getAll(),
    ].map((queryKey) => {
      return queryClient.invalidateQueries({ queryKey });
    }),
  );
}

/**
 * Refreshes the lists an uninstall changes, and logs instead of throwing when
 * a refresh fails, so a failed refresh cannot hide how the uninstall went.
 */
async function _refreshQueriesOrLog(queryClient: QueryClient): Promise<void> {
  try {
    await _invalidateUninstallQueries(queryClient);
  } catch (error) {
    Logger.error("Could not refresh the lists after an uninstall", { error });
  }
}

type UninstallAndRefreshOptions = {
  installationId: PluginInstallation.Id;
  datasetIds: readonly Dataset.Id[];
  rows: readonly UninstallContentRow[];
  queryClient: QueryClient;
};

/**
 * Uninstalls the plugin, deletes the chosen datasets, and refreshes the lists
 * that showed them, whether or not the uninstall succeeded. Throws when the
 * uninstall itself fails.
 */
async function _uninstallAndRefresh(
  options: Readonly<UninstallAndRefreshOptions>,
): Promise<UninstallSummary> {
  const { datasetIds, rows } = options;
  try {
    const outcome = await uninstallPluginAndDeleteDatasets({
      installationId: options.installationId,
      datasetIds,
    });
    return {
      deletedCount: outcome.deletedDatasetIds.length,
      refusedNames: _listRowNames({
        rows,
        datasetIds: outcome.refusedDatasetIds,
      }),
      incompleteNames: _listRowNames({
        rows,
        datasetIds: outcome.incompleteDatasetIds,
      }),
      unreadNames: _listRowNames({
        rows,
        datasetIds: outcome.unreadDatasetIds,
      }),
    };
  } finally {
    // Also after a failure: the install row may be gone even when the check
    // that proves it throws, so the lists must not keep showing it.
    await _refreshQueriesOrLog(options.queryClient);
  }
}

/**
 * Returns a function that writes one sentence for each kind of dataset that
 * was not deleted, in the order incomplete, could not be checked, refused.
 * It returns no sentences when every chosen dataset was handled.
 */
function useBuildUninstallWarnings(): (summary: UninstallSummary) => string[] {
  const { t, i18n } = useLingui();
  return ({ refusedNames, incompleteNames, unreadNames }) => {
    const listFormat = new Intl.ListFormat(i18n.locale, {
      type: "conjunction",
    });
    const warnings: string[] = [];
    if (incompleteNames.length > 0) {
      const incompleteList = listFormat.format(incompleteNames);
      warnings.push(
        t`These datasets could not be fully deleted. Their data may already be gone. Check them in Data Sources and delete them again: ${incompleteList}`,
      );
    }
    if (unreadNames.length > 0) {
      const unreadList = listFormat.format(unreadNames);
      warnings.push(
        t`These datasets were not deleted because we could not check them, and they are still in Data Sources: ${unreadList}`,
      );
    }
    if (refusedNames.length > 0) {
      const refusedList = listFormat.format(refusedNames);
      warnings.push(
        t`These datasets were not deleted because you can't delete them, and they are still in Data Sources: ${refusedList}`,
      );
    }
    return warnings;
  };
}

/**
 * Says how the uninstall went. A dataset whose delete did not finish, one
 * that could not be checked, and one the user may not delete each get their
 * own sentence, and all go in one warning when several happen, so no failure
 * hides behind a success.
 */
function useNotifyUninstallOutcome(
  pluginName: string,
): (summary: UninstallSummary) => void {
  const { t } = useLingui();
  const buildWarnings = useBuildUninstallWarnings();
  return (summary) => {
    const title = t`${pluginName} uninstalled`;
    const warnings = buildWarnings(summary);
    if (warnings.length > 0) {
      notifyWarning({ title, message: warnings.join(" ") });
      return;
    }
    if (summary.deletedCount === 0) {
      notifySuccess(title);
      return;
    }
    notifySuccess({
      title,
      message: plural(summary.deletedCount, {
        one: "# dataset deleted.",
        other: "# datasets deleted.",
      }),
    });
  };
}

/**
 * Returns a function that turns an uninstall failure into the message the
 * admin reads. An `UninstallPluginError` gets copy chosen by its `reason`.
 * Any other error gets a generic sentence, since its own message is developer
 * text and is only logged.
 */
function useBuildUninstallErrorMessage(
  pluginName: string,
): (error: unknown) => string {
  const { t } = useLingui();
  return (error) => {
    if (error instanceof UninstallPluginError) {
      return error.reason === "still_installed"
        ? t`${pluginName} is still installed. You may not have permission to uninstall it.`
        : t`We could not confirm the uninstall. Check the plugin list, then try again.`;
    }
    return t`Something went wrong while uninstalling. Try again.`;
  };
}

/** What `useRunUninstall` gives the uninstall modal. */
type RunUninstall = {
  /** Uninstalls the plugin and deletes the datasets with these ids. */
  run: (datasetIds: readonly Dataset.Id[]) => Promise<void>;
  isRunning: boolean;
};

type UseRunUninstallOptions = {
  pluginName: string;
  installationId: PluginInstallation.Id;
  rows: readonly UninstallContentRow[];
  onDone: () => void;
};

/**
 * Runs an uninstall from the uninstall modal: uninstalls, deletes the
 * chosen datasets, refreshes the lists they appear in, says how it went,
 * and closes the modal. When the uninstall itself fails, it says so and
 * leaves the modal open.
 */
export function useRunUninstall(
  options: Readonly<UseRunUninstallOptions>,
): RunUninstall {
  const { t } = useLingui();
  const { pluginName } = options;
  const queryClient = useQueryClient();
  const notifyOutcome = useNotifyUninstallOutcome(pluginName);
  const buildErrorMessage = useBuildUninstallErrorMessage(pluginName);
  const [isRunning, setIsRunning] = useState(false);
  const run = async (datasetIds: readonly Dataset.Id[]): Promise<void> => {
    setIsRunning(true);
    let summary: UninstallSummary;
    try {
      summary = await _uninstallAndRefresh({
        installationId: options.installationId,
        datasetIds,
        rows: options.rows,
        queryClient,
      });
    } catch (error) {
      Logger.error("Could not uninstall a plugin", {
        installationId: options.installationId,
        error,
      });
      notifyError({
        title: t`Could not update ${pluginName}`,
        message: buildErrorMessage(error),
      });
      return;
    } finally {
      setIsRunning(false);
    }
    notifyOutcome(summary);
    options.onDone();
  };
  return { run, isRunning };
}
