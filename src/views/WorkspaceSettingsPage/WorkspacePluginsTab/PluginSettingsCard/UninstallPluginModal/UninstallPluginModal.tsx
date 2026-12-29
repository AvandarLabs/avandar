import {
  DependentsLoadingContext,
  useDependentsLoadingTracker,
} from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/useDependentsLoading/useDependentsLoading";
import { UninstallModalBody } from "./UninstallModalBody";
import type { PluginInstallation } from "$/models/PluginInstallation/PluginInstallation";

/**
 * Why the modal is closing: the admin backed out, or the plugin was
 * uninstalled. The opener uses it to decide where focus goes next.
 */
export type UninstallModalCloseReason = "cancelled" | "uninstalled";

type Props = Readonly<{
  pluginName: string;
  pluginId: string;
  installationId: PluginInstallation.Id;

  /** The modal this is in, kept open while the uninstall runs. */
  modalId: string;
  onClose: (reason: UninstallModalCloseReason) => void;
}>;

/**
 * The body of the uninstall dialog of a plugin that imported datasets into
 * the workspace. It lists them, every one kept unless the admin checks it for
 * deletion, then uninstalls and deletes the checked ones. It keeps the modal
 * it is rendered in open while the uninstall runs, and closes it when done.
 * The confirm button waits until what reads each checked dataset has loaded,
 * so an admin never deletes a dataset before seeing what stops working.
 * When the datasets could not be loaded, it says so with a Retry and still
 * offers an uninstall that keeps every dataset.
 */
export function UninstallPluginModal(props: Props): JSX.Element {
  const dependents = useDependentsLoadingTracker();
  return (
    <DependentsLoadingContext.Provider value={dependents.report}>
      <UninstallModalBody
        {...props}
        isWaitingForDependents={dependents.isAnyLoading}
      />
    </DependentsLoadingContext.Provider>
  );
}
