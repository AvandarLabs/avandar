import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@/test-utils";
import { UninstallPluginModal } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/UninstallPluginModal";
import type { PluginInstallation } from "$/models/PluginInstallation/PluginInstallation";
import type { UninstallModalCloseReason } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/UninstallPluginModal";
import type { ReactNode } from "react";

/** Stubbed content dataset row for `UninstallPluginModal` tests. */
export type UninstallRowStub = {
  datasetId: string;
  name: string;
  canDelete: boolean;
};

/** Stubbed uninstall result summary for `UninstallPluginModal` tests. */
export type UninstallOutcomeStub = {
  deletedDatasetIds: string[];
  refusedDatasetIds: string[];
  incompleteDatasetIds: string[];
  unreadDatasetIds: string[];
};

/** Returns default dataset rows for UninstallPluginModal tests. */
export function createDefaultUninstallRows(): UninstallRowStub[] {
  return [
    {
      datasetId: "dataset-districts",
      name: "Mozambique districts",
      canDelete: true,
    },
    {
      datasetId: "dataset-provinces",
      name: "Mozambique provinces",
      canDelete: true,
    },
    {
      datasetId: "dataset-facilities",
      name: "Health facilities",
      canDelete: false,
    },
  ];
}

function _buildUninstallModal(
  onClose: (reason: UninstallModalCloseReason) => void,
): JSX.Element {
  return (
    <UninstallPluginModal
      pluginName="Mozambique"
      pluginId="avandar.mozambique"
      installationId={"installation-1" as PluginInstallation.Id}
      modalId="modal-1"
      onClose={onClose}
    />
  );
}

/** Renders UninstallPluginModal inside a fresh QueryClientProvider. */
export function renderUninstallModal(
  onClose: (reason: UninstallModalCloseReason) => void,
): { rerenderModal: () => void } {
  const queryClient = new QueryClient();
  const { rerender } = render(_buildUninstallModal(onClose), {
    wrapper: ({ children }: { children: ReactNode }) => {
      return (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      );
    },
  });
  return {
    rerenderModal: () => {
      rerender(_buildUninstallModal(onClose));
    },
  };
}

/** Toggles a dataset deletion checkbox by its display name. */
export function checkUninstallDataset(name: string): void {
  fireEvent.click(screen.getByRole("checkbox", { name: `Delete ${name}` }));
}
