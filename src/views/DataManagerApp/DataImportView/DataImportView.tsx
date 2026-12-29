import { where } from "@avandar/utils";
import { Trans } from "@lingui/react/macro";
import { VisuallyHidden } from "@mantine/core";
import { useState } from "react";
import { SubscriptionModule } from "$/models/Subscription/SubscriptionModule/SubscriptionModule";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { SubscriptionPermissionsClient } from "@/clients/SubscriptionPermissionsClient";
import { AppView } from "@/components/layouts/AppView/AppView";
import { AppViewBody } from "@/components/layouts/AppView/AppViewBody/AppViewBody";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { DataImportTabs } from "@/views/DataManagerApp/DataImportView/DataImportTabs/DataImportTabs";
import { DatasetLimitReachedModal } from "@/views/DataManagerApp/DataImportView/DatasetLimitReachedModal/DatasetLimitReachedModal";
import type { Subscription } from "$/models/Subscription/Subscription";
import type { DataImportTabId } from "@/views/DataManagerApp/DataImportView/DataImportTabs/DataImportTabs";

function useWorkspaceAddDatasetState(): {
  subscription: Subscription.T | undefined;
  isAddAllowed: boolean;
} {
  const workspace = useCurrentWorkspace();
  const [allDatasets = []] = DatasetClient.useGetAll(
    where("workspace_id", "eq", workspace.id),
  );
  const [canAddDatasetPermission] =
    SubscriptionPermissionsClient.useCanAddDataset({
      subscriptionId: workspace.subscription?.id ?? "",
      useQueryOptions: { enabled: !!workspace.subscription?.id },
    });
  // Backend check when known; optimistic frontend fallback while it loads.
  const isAddAllowed =
    canAddDatasetPermission?.allowed ??
    SubscriptionModule.canAddDatasets({
      subscription: workspace.subscription,
      numDatasetsInWorkspace: allDatasets.length,
    });
  return { subscription: workspace.subscription, isAddAllowed };
}

/**
 * Workspace dataset import surface hosting manual uploads, the open data
 * catalog, and external connector tabs, plus the plan-limit upgrade modal.
 */
export function DataImportView(): JSX.Element {
  const { subscription, isAddAllowed } = useWorkspaceAddDatasetState();
  const [isLimitModalDismissed, setIsLimitModalDismissed] = useState(false);
  const [activeTabId, setActiveTabId] =
    useState<DataImportTabId>("upload-view");
  const isLimitModalOpen =
    SubscriptionModule.shouldPromptForDatasetLimitUpgrade({
      subscription,
      isAddAllowed,
    }) && !isLimitModalDismissed;

  return (
    <AppView>
      {/* Tabs name each flow; keep the page heading for screen readers. */}
      <VisuallyHidden component="h1">
        <Trans>Import data</Trans>
      </VisuallyHidden>

      {/*
       * Open data catalog scrolls inside its own panes, so hold the body to
       * the visible height while that tab is active.
       */}
      <AppViewBody isFillHeight={activeTabId === "open-data-catalog"}>
        <DataImportTabs
          isAddAllowed={isAddAllowed}
          onTabChange={setActiveTabId}
        />
      </AppViewBody>

      {/*
       * Dismissable upgrade prompt when the workspace cannot add more
       * datasets; uploads remain blocked via the disabled state in tabs.
       */}
      <DatasetLimitReachedModal
        subscription={subscription}
        isOpened={isLimitModalOpen}
        onClose={() => {
          setIsLimitModalDismissed(true);
        }}
      />
    </AppView>
  );
}
