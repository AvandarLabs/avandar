import { Model } from "@avandar/models";
import { useQuery } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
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

type UserProfileIds = { userId: User.Id; profileId: UserProfile.Id };

type CreateMapContextSnapshot = {
  workspaceSlug: string;
  workspaceId: Workspace.Id;
  validDatasetId: string | undefined;
  userProfile: UserProfileIds | undefined;
};

/**
 * Looks up the dataset a new map should start from, or `null` when the user
 * cannot read it in this workspace or the lookup fails. Called by
 * `usePreselectedDataset` and `_getDatasetForInsert`.
 */
async function _fetchPreselectedDataset(
  options: Readonly<{ workspaceId: Workspace.Id; datasetId: string }>,
): Promise<Dataset.T | null> {
  const { workspaceId, datasetId } = options;
  try {
    const rows = await DatasetClient.getAll({
      where: { workspace_id: { eq: workspaceId }, id: { eq: datasetId } },
    });
    const dataset = rows.find((row) => {
      return row.id === datasetId && row.workspaceId === workspaceId;
    });
    // React Query cannot cache `undefined`: it would keep the previous dataset.
    return dataset ?? null;
  } catch {
    return null;
  }
}

function usePreselectedDataset(
  options: Readonly<{ workspaceId: Workspace.Id; datasetId?: string }>,
): {
  dataset: Dataset.T | undefined;
  validDatasetId: string | undefined;
  isResolving: boolean;
} {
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
  return { dataset, validDatasetId, isResolving };
}

function _buildNewMapData(
  options: Readonly<{
    name: string;
    workspaceId: Workspace.Id;
    userProfile: UserProfileIds;
    dataset: Dataset.T | undefined;
  }>,
) {
  const config = options.dataset
    ? AvaMapConfig.withLayerAdded({
        config: AvaMapConfig.makeEmpty(),
        layer: MapLayer.fromDataSource({
          dataSource: options.dataset,
          name: options.dataset.name,
        }),
      })
    : AvaMapConfig.makeEmpty();
  return Model.make("AvaMap", {
    name: options.name,
    description: undefined,
    slug: undefined,
    workspaceId: options.workspaceId,
    ownerId: options.userProfile.userId,
    ownerProfileId: options.userProfile.profileId,
    config,
  });
}

function _isSnapshotCurrent(options: {
  started: CreateMapContextSnapshot;
  live: CreateMapContextSnapshot;
  isMounted: boolean;
}): boolean {
  const { started, live, isMounted } = options;
  return (
    isMounted &&
    live.workspaceId === started.workspaceId &&
    live.workspaceSlug === started.workspaceSlug &&
    live.validDatasetId === started.validDatasetId &&
    live.userProfile?.userId === started.userProfile?.userId &&
    live.userProfile?.profileId === started.userProfile?.profileId
  );
}

function useLiveCreateMapRefs(snapshot: CreateMapContextSnapshot) {
  const isMountedRef = useRef(true);
  const liveSnapshotRef = useRef(snapshot);
  liveSnapshotRef.current = snapshot;
  const isSubmittingRef = useRef(false);
  useEffect(function trackCreateMapMountState() {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  return { isMountedRef, liveSnapshotRef, isSubmittingRef };
}

type ResolveDatasetForInsertOptions = {
  started: CreateMapContextSnapshot;
  expectedDatasetId: string | undefined;
  isMountedRef: { current: boolean };
  liveSnapshotRef: { current: CreateMapContextSnapshot };
  queryClient: ReturnType<typeof useQueryClient>;
};

async function _getDatasetForInsert(
  options: Readonly<ResolveDatasetForInsertOptions>,
): Promise<
  { proceed: true; dataset: Dataset.T | undefined } | { proceed: false }
> {
  const { started, expectedDatasetId, isMountedRef, liveSnapshotRef } = options;
  if (!expectedDatasetId) {
    return { proceed: true, dataset: undefined };
  }
  const freshDataset = await _fetchPreselectedDataset({
    workspaceId: started.workspaceId,
    datasetId: expectedDatasetId,
  });
  const stillCurrent = _isSnapshotCurrent({
    started,
    live: liveSnapshotRef.current,
    isMounted: isMountedRef.current,
  });
  if (!stillCurrent || !freshDataset) {
    if (stillCurrent && !freshDataset) {
      options.queryClient.setQueryData(
        [
          "map-create-preselected-dataset",
          started.workspaceId,
          expectedDatasetId,
        ],
        null,
      );
    }
    return { proceed: false };
  }
  return { proceed: true, dataset: freshDataset };
}

type RunCreateMapFlowOptions = {
  started: CreateMapContextSnapshot;
  userProfile: UserProfileIds;
  expectedDatasetId: string | undefined;
  untitledName: string;
  isMountedRef: { current: boolean };
  liveSnapshotRef: { current: CreateMapContextSnapshot };
  isSubmittingRef: { current: boolean };
  setIsVerifying: (value: boolean) => void;
  queryClient: ReturnType<typeof useQueryClient>;
  insertMapAsync: ReturnType<typeof AvaMapClient.useInsert>[0]["async"];
  navigate: ReturnType<typeof useNavigate>;
};

type NavigateIfCurrentOptions = {
  started: CreateMapContextSnapshot;
  live: CreateMapContextSnapshot;
  isMounted: boolean;
  createdMap: { id: string; workspaceId: string };
  navigate: ReturnType<typeof useNavigate>;
};

function _navigateIfCurrent(options: NavigateIfCurrentOptions): void {
  const stillCurrent = _isSnapshotCurrent({
    started: options.started,
    live: options.live,
    isMounted: options.isMounted,
  });
  if (
    !stillCurrent ||
    options.createdMap.workspaceId !== options.started.workspaceId
  ) {
    return;
  }
  const link = AppLinks.mapEditor({
    workspaceSlug: options.started.workspaceSlug,
    mapId: options.createdMap.id,
  });
  options.navigate({ to: link.to, params: link.params });
}

async function _runCreateMapFlow(
  options: Readonly<RunCreateMapFlowOptions>,
): Promise<void> {
  const { started, isMountedRef, liveSnapshotRef } = options;
  options.isSubmittingRef.current = true;
  if (options.expectedDatasetId) {
    options.setIsVerifying(true);
  }
  try {
    let datasetForMap: Dataset.T | undefined;
    if (options.expectedDatasetId) {
      const resolved = await _getDatasetForInsert(options);
      if (!resolved.proceed) {
        return;
      }
      datasetForMap = resolved.dataset;
    }
    const createdMap = await options.insertMapAsync({
      data: _buildNewMapData({
        name: options.untitledName,
        workspaceId: started.workspaceId,
        userProfile: options.userProfile,
        dataset: datasetForMap,
      }),
    });
    _navigateIfCurrent({
      started,
      live: liveSnapshotRef.current,
      isMounted: isMountedRef.current,
      createdMap,
      navigate: options.navigate,
    });
  } catch {
    // `useMutation` reports insert errors via its default error reporter.
  } finally {
    options.isSubmittingRef.current = false;
    if (isMountedRef.current) {
      options.setIsVerifying(false);
    }
  }
}

type UseCreateMapActionOptions = {
  workspaceSlug: string;
  workspaceId: Workspace.Id;
  validDatasetId: string | undefined;
  preselectedDataset: Dataset.T | undefined;
  isResolving: boolean;
  untitledName: string;
};

function useCreateMapAction(options: Readonly<UseCreateMapActionOptions>): {
  onCreateClick: () => void;
  isPending: boolean;
  isDisabled: boolean;
} {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [userProfile] = useCurrentUserProfile();
  const [isVerifying, setIsVerifying] = useState(false);
  const snapshot: CreateMapContextSnapshot = {
    workspaceSlug: options.workspaceSlug,
    workspaceId: options.workspaceId,
    validDatasetId: options.validDatasetId,
    userProfile,
  };
  const { isMountedRef, liveSnapshotRef, isSubmittingRef } =
    useLiveCreateMapRefs(snapshot);
  const [insertMap, isInsertPending] = AvaMapClient.useInsert({
    queryToInvalidate: AvaMapClient.QueryKeys.getAll(),
  });
  const isPending = isVerifying || isInsertPending;
  const isDisabled = !userProfile || options.isResolving || isPending;

  const onCreateClick = () => {
    if (isDisabled || isSubmittingRef.current || !userProfile) {
      return;
    }
    void _runCreateMapFlow({
      started: snapshot,
      userProfile,
      expectedDatasetId: options.preselectedDataset?.id,
      untitledName: options.untitledName,
      isMountedRef,
      liveSnapshotRef,
      isSubmittingRef,
      setIsVerifying,
      queryClient,
      insertMapAsync: insertMap.async,
      navigate,
    });
  };
  return { onCreateClick, isPending, isDisabled };
}

/** Creates a map and opens its editor. Called by `MapListView`. */
export function CreateMapButton({
  workspaceSlug,
  datasetId,
}: Props): ReactNode {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  const {
    dataset: preselectedDataset,
    validDatasetId,
    isResolving,
  } = usePreselectedDataset({
    workspaceId: workspace.id,
    datasetId,
  });
  const { onCreateClick, isPending, isDisabled } = useCreateMapAction({
    workspaceSlug,
    workspaceId: workspace.id,
    validDatasetId,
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
