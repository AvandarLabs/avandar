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
  const { workspaceId, datasetId } = options;
  try {
    const rows = await DatasetClient.getAll({
      where: { workspace_id: { eq: workspaceId }, id: { eq: datasetId } },
    });
    return (
      rows.find((row) => {
        return row.id === datasetId && row.workspaceId === workspaceId;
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
    queryKey: ["map-create-preselected-dataset", options.workspaceId, validDatasetId],
    enabled: Boolean(validDatasetId),
    staleTime: 0,
    retry: false,
    queryFn: () => {
      if (!validDatasetId) {
        return Promise.resolve(null);
      }
      return _fetchPreselectedDataset({
        workspaceId: options.workspaceId,
        datasetId: validDatasetId,
      });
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
  const activeSubmissionRef = useRef<CreateMapContextSnapshot | undefined>(
    undefined,
  );
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  return { isMountedRef, liveSnapshotRef, activeSubmissionRef };
}

function useInsertMapMutation(options: {
  isMountedRef: { current: boolean };
  liveSnapshotRef: { current: CreateMapContextSnapshot };
  activeSubmissionRef: { current: CreateMapContextSnapshot | undefined };
}) {
  const navigate = useNavigate();
  return AvaMapClient.useInsert({
    queryToInvalidate: AvaMapClient.QueryKeys.getAll(),
    onSuccess: (createdMap) => {
      const started = options.activeSubmissionRef.current;
      options.activeSubmissionRef.current = undefined;
      if (!started) {
        return;
      }
      const isCurrent = _isSnapshotCurrent({
        started,
        live: options.liveSnapshotRef.current,
        isMounted: options.isMountedRef.current,
      });
      if (!isCurrent || createdMap.workspaceId !== started.workspaceId) {
        return;
      }
      const link = AppLinks.mapEditor({
        workspaceSlug: started.workspaceSlug,
        mapId: createdMap.id,
      });
      navigate({ to: link.to, params: link.params });
    },
    onSettled: () => {
      options.activeSubmissionRef.current = undefined;
    },
  });
}

type VerifyAndSubmitOptions = {
  started: CreateMapContextSnapshot;
  userProfile: UserProfileIds;
  expectedDatasetId: string;
  untitledName: string;
  isMountedRef: { current: boolean };
  liveSnapshotRef: { current: CreateMapContextSnapshot };
  activeSubmissionRef: { current: CreateMapContextSnapshot | undefined };
  setIsVerifying: (value: boolean) => void;
  queryClient: ReturnType<typeof useQueryClient>;
  insertMap: ReturnType<typeof AvaMapClient.useInsert>[0];
};

type SubmitCapturedMapOptions = {
  started: CreateMapContextSnapshot;
  userProfile: UserProfileIds;
  untitledName: string;
  dataset: Dataset.T | undefined;
  activeSubmissionRef: { current: CreateMapContextSnapshot | undefined };
  insertMap: ReturnType<typeof AvaMapClient.useInsert>[0];
};

function _submitCapturedMap(options: SubmitCapturedMapOptions): void {
  try {
    const data = _buildNewMapData({
      name: options.untitledName,
      workspaceId: options.started.workspaceId,
      userProfile: options.userProfile,
      dataset: options.dataset,
    });
    options.insertMap({ data });
  } catch {
    options.activeSubmissionRef.current = undefined;
  }
}

function _clearPreselectedDatasetCache(options: {
  queryClient: ReturnType<typeof useQueryClient>;
  workspaceId: Workspace.Id;
  datasetId: string;
}): void {
  const key = [
    "map-create-preselected-dataset",
    options.workspaceId,
    options.datasetId,
  ];
  options.queryClient.setQueryData(key, null);
}

async function _verifyAndSubmitPreselectedMap(
  options: Readonly<VerifyAndSubmitOptions>,
): Promise<void> {
  const { started, expectedDatasetId, isMountedRef, liveSnapshotRef } = options;
  let handedOffToInsert = false;
  options.setIsVerifying(true);
  try {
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
        _clearPreselectedDatasetCache({
          queryClient: options.queryClient,
          workspaceId: started.workspaceId,
          datasetId: expectedDatasetId,
        });
      }
      return;
    }
    handedOffToInsert = true;
    _submitCapturedMap({
      started,
      userProfile: options.userProfile,
      untitledName: options.untitledName,
      dataset: freshDataset,
      activeSubmissionRef: options.activeSubmissionRef,
      insertMap: options.insertMap,
    });
  } finally {
    if (!handedOffToInsert) {
      options.activeSubmissionRef.current = undefined;
    }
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

function _startCreateSubmission(
  options: Readonly<
    Omit<VerifyAndSubmitOptions, "expectedDatasetId"> & {
      expectedDatasetId: string | undefined;
    }
  >,
): void {
  options.activeSubmissionRef.current = options.started;
  if (!options.expectedDatasetId) {
    _submitCapturedMap({
      started: options.started,
      userProfile: options.userProfile,
      untitledName: options.untitledName,
      dataset: undefined,
      activeSubmissionRef: options.activeSubmissionRef,
      insertMap: options.insertMap,
    });
    return;
  }
  void _verifyAndSubmitPreselectedMap({
    ...options,
    expectedDatasetId: options.expectedDatasetId,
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
  const snapshot: CreateMapContextSnapshot = {
    workspaceSlug: options.workspaceSlug,
    workspaceId: options.workspaceId,
    validDatasetId: options.validDatasetId,
    userProfile,
  };
  const { isMountedRef, liveSnapshotRef, activeSubmissionRef } =
    useLiveCreateMapRefs(snapshot);
  const [insertMap, isInsertPending] = useInsertMapMutation({
    isMountedRef,
    liveSnapshotRef,
    activeSubmissionRef,
  });
  const isPending = isVerifying || isInsertPending;
  const isDisabled = !userProfile || options.isResolving || isPending;

  const onCreateClick = () => {
    const isBusy = activeSubmissionRef.current !== undefined;
    if (isDisabled || isBusy || !userProfile) {
      return;
    }
    _startCreateSubmission({
      started: snapshot,
      userProfile,
      expectedDatasetId: options.preselectedDataset?.id,
      untitledName: options.untitledName,
      isMountedRef,
      liveSnapshotRef,
      activeSubmissionRef,
      setIsVerifying,
      queryClient,
      insertMap,
    });
  };
  return { onCreateClick, isPending, isDisabled };
}

/**
 * Creates a new map and navigates to its editor. Captures one context
 * snapshot across click-time dataset verification and asynchronous insertion,
 * rechecking currency and workspace ownership before navigating.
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
