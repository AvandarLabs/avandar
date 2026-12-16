import { makeBucketMap, prop } from "@avandar/utils";
import { useMemo } from "react";
import { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import {
  makeNavLinkFromCrosswalk,
  makeNavLinkFromDataset,
  makeNavLinkFromDictionary,
} from "@/views/DataManagerApp/DatasetNavbar/datasetNavbarLinkHelpers";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  DatasetGroup,
  DatasetNavbarLink,
} from "@/views/DataManagerApp/DatasetNavbar/datasetNavbarLinkHelpers";

type UseDatasetNavbarDataOptions = {
  datasets: readonly Dataset.T[];
  dictionaries: readonly DataDictionary.T[];
  crosswalks: readonly Crosswalk.T[];
  filter: string;
};

/** Filtered and grouped link rows for `DatasetNavbar`. */
export type DatasetNavbarData = {
  datasetGroups: readonly DatasetGroup[];
  dictionaryLinks: readonly DatasetNavbarLink[];
  crosswalkLinks: readonly DatasetNavbarLink[];
  totalCount: number;
  isGrouped: boolean;
};

function _filterByName<TItem extends { name: string }>({
  items,
  filter,
}: {
  items: readonly TItem[];
  filter: string;
}): readonly TItem[] {
  const query = filter.trim().toLocaleLowerCase();
  if (query === "") {
    return items;
  }
  return items.filter((item) => {
    return item.name.toLocaleLowerCase().includes(query);
  });
}

function _buildDatasetGroups(
  options: Readonly<{
    datasets: readonly Dataset.T[];
    localDatasetIds: ReadonlySet<Dataset.Id>;
    workspaceSlug: string;
    isOnline: boolean;
  }>,
): DatasetGroup[] {
  const { datasets, localDatasetIds, workspaceSlug, isOnline } = options;
  const datasetsByType = makeBucketMap(datasets, {
    keyFn: prop("sourceType"),
  });
  return DatasetSource.SourceTypes.flatMap((sourceType) => {
    const datasetsOfType = datasetsByType.get(sourceType) ?? [];
    if (datasetsOfType.length === 0) {
      return [];
    }
    return [
      {
        sourceType,
        links: datasetsOfType.map((dataset) => {
          return makeNavLinkFromDataset({
            workspaceSlug,
            dataset,
            showOfflineBadge: !isOnline && localDatasetIds.has(dataset.id),
            isOfflineUnavailable: !isOnline && !localDatasetIds.has(dataset.id),
          });
        }),
      },
    ];
  });
}

function useLocalDatasetIdSet(): ReadonlySet<Dataset.Id> {
  const workspace = useCurrentWorkspace();
  const [userProfile] = useCurrentUserProfile();
  const userId = userProfile?.userId;
  const [localDatasets] = LocalDatasetClient.useGetAll({
    where: {
      userId: { eq: userId! },
      workspaceId: { eq: workspace.id },
    },
    useQueryOptions: { enabled: !!userId },
  });
  return useMemo(() => {
    const rows: ReadonlyArray<{ datasetId: Dataset.Id }> = localDatasets ?? [];
    return new Set(rows.map(prop("datasetId")));
  }, [localDatasets]);
}

/**
 * Computes the filtered dataset groups, dictionary links, crosswalk links,
 * and grouping flags rendered by `DatasetNavbar`.
 */
export function useDatasetNavbarData(
  options: Readonly<UseDatasetNavbarDataOptions>,
): DatasetNavbarData {
  const { datasets, dictionaries, crosswalks, filter } = options;
  const workspaceSlug = useCurrentWorkspace().slug;
  const localDatasetIds = useLocalDatasetIdSet();
  const isOnline = useIsOnline();

  const datasetGroups = useMemo(() => {
    return _buildDatasetGroups({
      datasets: _filterByName({ items: datasets, filter }),
      localDatasetIds,
      workspaceSlug,
      isOnline,
    });
  }, [datasets, filter, localDatasetIds, workspaceSlug, isOnline]);

  const dictionaryLinks = useMemo(() => {
    return _filterByName({ items: dictionaries, filter }).map((dictionary) => {
      return makeNavLinkFromDictionary({ workspaceSlug, dictionary });
    });
  }, [dictionaries, filter, workspaceSlug]);

  const crosswalkLinks = useMemo(() => {
    return _filterByName({ items: crosswalks, filter }).map((crosswalk) => {
      return makeNavLinkFromCrosswalk({ workspaceSlug, crosswalk });
    });
  }, [crosswalks, filter, workspaceSlug]);

  const totalCount = datasets.length + dictionaries.length + crosswalks.length;
  const isGrouped =
    datasetGroups.length +
      (dictionaryLinks.length > 0 ? 1 : 0) +
      (crosswalkLinks.length > 0 ? 1 : 0) >
    1;

  return {
    datasetGroups,
    dictionaryLinks,
    crosswalkLinks,
    totalCount,
    isGrouped,
  };
}
