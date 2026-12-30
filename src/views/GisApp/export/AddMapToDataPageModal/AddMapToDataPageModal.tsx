import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { useState } from "react";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { isNewFormatConfig } from "@/clients/dataPages/drafts/isNewFormatConfig/isNewFormatConfig";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { SaveToDataPageCreateMode } from "@/views/DataExplorerApp/SaveToDataPageModal/SaveToDataPageCreateMode";
import { SaveToDataPageListMode } from "@/views/DataExplorerApp/SaveToDataPageModal/SaveToDataPageListMode";
import { useAddMapToDataPage } from "@/views/GisApp/export/AddMapToDataPageModal/useAddMapToDataPage";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

type Props = { mapId: AvaMap.Id; workspaceSlug: string; onClose: () => void };

const NO_DATA_PAGES: readonly DataPage.T[] = [];

/** The current user's own data pages in this workspace. */
function useOwnDataPages(): [
  dataPages: readonly DataPage.T[],
  isLoading: boolean,
] {
  const workspace = useCurrentWorkspace();
  const [userProfile, isLoadingUserProfile] = useCurrentUserProfile();
  const [dataPages, isLoadingDataPages] = DataPageClient.useGetAll({
    where: userProfile
      ? {
          workspace_id: { eq: workspace.id },
          owner_id: { eq: userProfile.userId },
        }
      : undefined,
    useQueryOptions: { enabled: userProfile !== undefined },
  });
  return [
    (dataPages ?? NO_DATA_PAGES).filter((page) => {
      return !isNewFormatConfig(page.config);
    }),
    isLoadingUserProfile || isLoadingDataPages,
  ];
}

/**
 * The body of the GIS "Add to data page" modal: pick one of your data pages
 * or create one, with the same pickers as the explorer's "Save to data page".
 * Either way the data page gains a Map block showing this map.
 */
export function AddMapToDataPageModal(props: Readonly<Props>): ReactNode {
  const { mapId, workspaceSlug, onClose } = props;
  const { t } = useLingui();
  const [dataPages, isLoading] = useOwnDataPages();
  const [isCreateMode, setIsCreateMode] = useState(false);
  const actions = useAddMapToDataPage({ mapId, workspaceSlug, onClose });
  const isMutating = actions.isAdding || actions.isCreating;
  const hasDataPages = dataPages.length > 0;
  const onBackToList = (): void => {
    setIsCreateMode(false);
  };
  return (
    <Stack gap="md">
      <Text c="dimmed" size="sm">
        {t`Pick a dashboard to add this map to, or create one.`}
      </Text>
      {isCreateMode || (!isLoading && !hasDataPages) ? (
        <SaveToDataPageCreateMode
          defaultName={t`Untitled dashboard`}
          isCreating={actions.isCreating}
          isDisabled={isMutating}
          showEmptyStateBanner={!hasDataPages}
          onBack={hasDataPages ? onBackToList : undefined}
          onCancel={onClose}
          onSubmit={actions.createDataPage}
        />
      ) : (
        <SaveToDataPageListMode
          dataPages={dataPages}
          isLoading={isLoading}
          isSaving={actions.isAdding}
          isDisabled={isMutating}
          onSwitchToCreate={() => {
            setIsCreateMode(true);
          }}
          onCancel={onClose}
          onSelectAndSave={actions.addToDataPage}
        />
      )}
    </Stack>
  );
}
