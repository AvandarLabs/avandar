import { Model } from "@avandar/models";
import { useQuery } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useNavigate } from "@tanstack/react-router";
import { useRef } from "react";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { MapDatasetSearch } from "@/views/GisApp/MapListView/MapDatasetSearch/MapDatasetSearch";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

type Props = { workspaceSlug: string; datasetId?: string };

async function _fetchPreselectedDataset(
  options: Readonly<{ workspaceId: Workspace.Id; datasetId: string }>,
): Promise<Dataset.T | null> {
  try {
    const rows = await DatasetClient.getAll({
      where: {
        workspace_id: { eq: options.workspaceId },
        id: { eq: options.datasetId },
      },
    });
    return (
      rows.find((row) => {
        return (
          row.id === options.datasetId &&
          row.workspaceId === options.workspaceId
        );
      }) ?? null
    );
  } catch {
    return null;
  }
}

function usePreselectedDataset(
  options: Readonly<{ workspaceId: Workspace.Id; datasetId?: string }>,
): { dataset: Dataset.T | undefined; isResolving: boolean } {
  const validDatasetId = options.datasetId
    ? MapDatasetSearch.parse({ datasetId: options.datasetId }).datasetId
    : undefined;
  const [loadedDataset, isLoading, queryResult] = useQuery({
    queryKey: [
      "map-create-preselected-dataset",
      options.workspaceId,
      validDatasetId,
    ],
    enabled: Boolean(validDatasetId),
    staleTime: 0,
    retry: false,
    queryFn: () => {
      return validDatasetId
        ? _fetchPreselectedDataset({
            workspaceId: options.workspaceId,
            datasetId: validDatasetId,
          })
        : Promise.resolve(null);
    },
  });
  const isResolving =
    Boolean(validDatasetId) && (isLoading || queryResult.isFetching);
  const dataset =
    validDatasetId &&
    !isResolving &&
    loadedDataset?.id === validDatasetId &&
    loadedDataset.workspaceId === options.workspaceId
      ? loadedDataset
      : undefined;
  return { dataset, isResolving };
}

function _buildInitialMapConfig(
  dataset: Dataset.T | undefined,
): AvaMapConfig.T {
  if (!dataset) {
    return AvaMapConfig.makeEmpty();
  }
  return AvaMapConfig.withLayerAdded({
    config: AvaMapConfig.makeEmpty(),
    layer: MapLayer.fromDataSource({
      dataSource: dataset,
      name: dataset.name,
    }),
  });
}

function _buildNewMapData(
  options: Readonly<{
    name: string;
    workspaceId: Workspace.Id;
    userProfile: { userId: User.Id; profileId: UserProfile.Id };
    dataset: Dataset.T | undefined;
  }>,
) {
  return Model.make("AvaMap", {
    name: options.name,
    description: undefined,
    slug: undefined,
    workspaceId: options.workspaceId,
    ownerId: options.userProfile.userId,
    ownerProfileId: options.userProfile.profileId,
    config: _buildInitialMapConfig(options.dataset),
  });
}

type UseCreateMapActionOptions = {
  workspaceSlug: string;
  workspaceId: Workspace.Id;
  preselectedDataset: Dataset.T | undefined;
  isResolving: boolean;
  untitledName: string;
};

function useCreateMapAction(
  options: Readonly<UseCreateMapActionOptions>,
): { onCreateClick: () => void; isPending: boolean; isDisabled: boolean } {
  const navigate = useNavigate();
  const [userProfile] = useCurrentUserProfile();
  const isSubmittingRef = useRef(false);
  const [insertMap, isPending] = AvaMapClient.useInsert({
    queryToInvalidate: AvaMapClient.QueryKeys.getAll(),
    onSuccess: (createdMap) => {
      isSubmittingRef.current = false;
      const link = AppLinks.mapEditor({
        workspaceSlug: options.workspaceSlug,
        mapId: createdMap.id,
      });
      navigate({ to: link.to, params: link.params });
    },
    onSettled: () => {
      isSubmittingRef.current = false;
    },
  });
  const isDisabled = !userProfile || options.isResolving || isPending;
  const onCreateClick = () => {
    if (isDisabled || isSubmittingRef.current) {
      return;
    }
    isSubmittingRef.current = true;
    insertMap({
      data: _buildNewMapData({
        name: options.untitledName,
        workspaceId: options.workspaceId,
        userProfile,
        dataset: options.preselectedDataset,
      }),
    });
  };
  return { onCreateClick, isPending, isDisabled };
}

/**
 * Creates a new map and navigates to its editor. When a readable dataset is
 * preselected from the Maps search query, clicking creates one map with that
 * dataset as its initial layer.
 */
export function CreateMapButton({
  workspaceSlug,
  datasetId,
}: Props): ReactNode {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  const { dataset: preselectedDataset, isResolving } = usePreselectedDataset({
    workspaceId: workspace.id,
    datasetId,
  });
  const { onCreateClick, isPending, isDisabled } = useCreateMapAction({
    workspaceSlug,
    workspaceId: workspace.id,
    preselectedDataset,
    isResolving,
    untitledName: t`Untitled map`,
  });
  return (
    <Button
      leftSection={<IconPlus size={16} />}
      loading={isPending}
      disabled={isDisabled}
      onClick={onCreateClick}
      size="compact-sm"
    >
      {preselectedDataset
        ? t`New map with ${preselectedDataset.name}`
        : t`New map`}
    </Button>
  );
}
