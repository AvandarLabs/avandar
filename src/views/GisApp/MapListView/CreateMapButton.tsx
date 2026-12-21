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

type CreateMapContextSnapshot = Readonly<{
  workspaceSlug: string;
  workspaceId: Workspace.Id;
  validDatasetId: string | undefined;
  userProfile: UserProfileIds | undefined;
}>;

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
    userProfile: UserProfileIds;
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

type UseCreateMapActionOptions = {
  workspaceSlug: string;
  workspaceId: Workspace.Id;
  validDatasetId: string | undefined;
  preselectedDataset: Dataset.T | undefined;
  isResolving: boolean;
  untitledName: string;
};

function useLiveCreateMapRefs(snapshot: CreateMapContextSnapshot) {
  const isMountedRef = useRef(true);
  const liveSnapshotRef = useRef(snapshot);
  liveSnapshotRef.current = snapshot;
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  return { isMountedRef, liveSnapshotRef };
}

type VerifyPreselectedMapOptions = {
  snapshot: CreateMapContextSnapshot;
  expectedDatasetId: string;
  isMountedRef: { current: boolean };
  liveSnapshotRef: { current: CreateMapContextSnapshot };
  isSubmittingRef: { current: boolean };
  setIsVerifying: (value: boolean) => void;
  queryClient: ReturnType<typeof useQueryClient>;
  submitMap: (dataset: Dataset.T | undefined) => void;
};

async function _verifyAndSubmitPreselectedMap(
  options: Readonly<VerifyPreselectedMapOptions>,
): Promise<void> {
  const { snapshot, expectedDatasetId, isMountedRef, liveSnapshotRef } =
    options;
  options.setIsVerifying(true);
  const freshDataset = await _fetchPreselectedDataset({
    workspaceId: snapshot.workspaceId,
    datasetId: expectedDatasetId,
  });
  const stillCurrent = _isSnapshotCurrent({
    started: snapshot,
    live: liveSnapshotRef.current,
    isMounted: isMountedRef.current,
  });
  if (isMountedRef.current) {
    options.setIsVerifying(false);
  }
  if (!stillCurrent || !freshDataset) {
    options.isSubmittingRef.current = false;
    if (stillCurrent && !freshDataset) {
      options.queryClient.setQueryData(
        [
          "map-create-preselected-dataset",
          snapshot.workspaceId,
          expectedDatasetId,
        ],
        null,
      );
    }
    return;
  }
  options.submitMap(freshDataset);
}

function useInsertMapMutation(options: {
  liveSnapshotRef: { current: CreateMapContextSnapshot };
  isSubmittingRef: { current: boolean };
}) {
  const navigate = useNavigate();
  return AvaMapClient.useInsert({
    queryToInvalidate: AvaMapClient.QueryKeys.getAll(),
    onSuccess: (createdMap) => {
      options.isSubmittingRef.current = false;
      const link = AppLinks.mapEditor({
        workspaceSlug: options.liveSnapshotRef.current.workspaceSlug,
        mapId: createdMap.id,
      });
      navigate({ to: link.to, params: link.params });
    },
    onSettled: () => {
      options.isSubmittingRef.current = false;
    },
  });
}

type SubmitNewMapOptions = {
  insertMap: ReturnType<typeof AvaMapClient.useInsert>[0];
  isSubmittingRef: { current: boolean };
  untitledName: string;
  workspaceId: Workspace.Id;
  userProfile: UserProfileIds;
  dataset: Dataset.T | undefined;
};

function _submitNewMap(
  options: Readonly<SubmitNewMapOptions>,
): void {
  try {
    const data = _buildNewMapData({
      name: options.untitledName,
      workspaceId: options.workspaceId,
      userProfile: options.userProfile,
      dataset: options.dataset,
    });
    options.insertMap({ data });
  } catch {
    options.isSubmittingRef.current = false;
  }
}

type RunCreateMapClickOptions = {
  snapshot: CreateMapContextSnapshot;
  userProfile: UserProfileIds;
  expectedDatasetId: string | undefined;
  untitledName: string;
  insertMap: ReturnType<typeof AvaMapClient.useInsert>[0];
  isMountedRef: { current: boolean };
  liveSnapshotRef: { current: CreateMapContextSnapshot };
  isSubmittingRef: { current: boolean };
  setIsVerifying: (value: boolean) => void;
  queryClient: ReturnType<typeof useQueryClient>;
};

function _runCreateMapClick(options: Readonly<RunCreateMapClickOptions>): void {
  options.isSubmittingRef.current = true;
  const submitMap = (dataset: Dataset.T | undefined) => {
    _submitNewMap({
      insertMap: options.insertMap,
      isSubmittingRef: options.isSubmittingRef,
      untitledName: options.untitledName,
      workspaceId: options.snapshot.workspaceId,
      userProfile: options.userProfile,
      dataset,
    });
  };
  if (!options.expectedDatasetId) {
    submitMap(undefined);
    return;
  }
  void _verifyAndSubmitPreselectedMap({
    snapshot: options.snapshot,
    expectedDatasetId: options.expectedDatasetId,
    isMountedRef: options.isMountedRef,
    liveSnapshotRef: options.liveSnapshotRef,
    isSubmittingRef: options.isSubmittingRef,
    setIsVerifying: options.setIsVerifying,
    queryClient: options.queryClient,
    submitMap,
  });
}

function useCreateMapAction(options: Readonly<UseCreateMapActionOptions>): {
  onCreateClick: () => void;
  isPending: boolean;
  isDisabled: boolean;
} {
  const queryClient = useQueryClient();
  const [userProfile] = useCurrentUserProfile();
  const [isVerifying, setIsVerifying] = useState(false);
  const isSubmittingRef = useRef(false);
  const snapshot: CreateMapContextSnapshot = {
    workspaceSlug: options.workspaceSlug,
    workspaceId: options.workspaceId,
    validDatasetId: options.validDatasetId,
    userProfile,
  };
  const { isMountedRef, liveSnapshotRef } = useLiveCreateMapRefs(snapshot);
  const [insertMap, isInsertPending] = useInsertMapMutation({
    liveSnapshotRef,
    isSubmittingRef,
  });
  const isPending = isVerifying || isInsertPending;
  const isDisabled = !userProfile || options.isResolving || isPending;

  const onCreateClick = () => {
    if (isDisabled || isSubmittingRef.current || !userProfile) {
      return;
    }
    _runCreateMapClick({
      snapshot,
      userProfile,
      expectedDatasetId: options.preselectedDataset?.id,
      untitledName: options.untitledName,
      insertMap,
      isMountedRef,
      liveSnapshotRef,
      isSubmittingRef,
      setIsVerifying,
      queryClient,
    });
  };
  return { onCreateClick, isPending, isDisabled };
}

/**
 * Creates a new map and navigates to its editor. When a readable dataset is
 * preselected from the Maps search query, clicking freshly re-verifies dataset
 * access and creates one map with that dataset as its initial layer.
 */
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
