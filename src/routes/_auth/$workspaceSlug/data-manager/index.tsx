import { where } from "@avandar/utils";
import { Center } from "@mantine/core";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DataManagerEmptyState } from "@/components/DataManagerEmptyState";
import { AppView } from "@/components/layouts/AppView/AppView";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import css from "./DataManagerRoot.module.css";
import type { ReactNode } from "react";

/**
 * The detail region before a dataset is picked.
 *
 * A workspace with no datasets gets the activation state instead of the
 * selection one: telling someone to choose from an empty list is the failure
 * this view exists to avoid.
 */
function DataManagerRoot(): ReactNode {
  const navigate = useNavigate();
  const workspace = useCurrentWorkspace();
  const [allDatasets, isLoadingDatasets] = DatasetClient.useGetAll(
    where("workspace_id", "eq", workspace.id),
  );

  if (isLoadingDatasets) {
    return (
      <AppView>
        <Center flex={1} />
      </AppView>
    );
  }

  // Inside `AppView` so the detail region keeps the lit content surface it
  // has once a dataset is picked.
  return (
    <AppView>
      <Center flex={1} p="lg" mih={0} className={css.dataManagerRootDetail}>
        <DataManagerEmptyState
          hasDatasets={(allDatasets?.length ?? 0) > 0}
          onImportClick={() => {
            navigate(AppLinks.dataImport(workspace.slug));
          }}
        />
      </Center>
    </AppView>
  );
}

/**
 * Registers the `_auth/$workspaceSlug/data-manager` route and its page
 * component.
 */
export const Route = createFileRoute("/_auth/$workspaceSlug/data-manager/")({
  component: DataManagerRoot,
});
