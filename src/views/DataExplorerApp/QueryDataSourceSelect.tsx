import { makeSelectOptions, Select } from "@avandar/ui";
import { makeBucketMap, prop, where } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useMemo, useState } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import { useOnBecomesDefined } from "@/lib/hooks/useOnBecomesDefined";
import { QueryDataSourceOptionRow } from "@/views/DataExplorerApp/QueryDataSourceOptionRow";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type {
  QueryDataSource,
  QueryDataSourceId,
} from "$/models/queries/QueryDataSource/QueryDataSource.types";
import type { UserId } from "$/models/User/User.types";
import type { SelectData, SelectOptionGroup, SelectProps } from "@avandar/ui";

type Props = {
  value?: QueryDataSource | null;
  defaultValue?: QueryDataSource | null;
  onChange?: (value: QueryDataSource | null) => void;
} & Omit<SelectProps<QueryDataSourceId>, "value" | "defaultValue" | "onChange">;

function useDatasetSourceGroupLabels(): Record<
  DatasetSource.SourceType,
  string
> {
  const { t } = useLingui();
  return useMemo(() => {
    return {
      csv_file: t`CSVs`,
      google_sheets: t`Google Sheets`,
      virtual: t`Derived Dataset`,
      open_data: t`Open Data`,
      xlsx_file: t`Excel files`,
      pdf_file: t`PDF files`,
      postgres_table: t`Databases`,
    };
  }, [t]);
}

type DatasetSelectOption = {
  value: QueryDataSourceId;
  label: string;
  disabled: boolean;
};

type QueryDataSourceCatalog = {
  datasets: Dataset.T[] | undefined;
  concepts: Concept.T[] | undefined;
  dataSources: QueryDataSource[];
  unqueryableOfflineIds: Set<QueryDataSourceId>;
};

type QueryDataSourceSelectState = {
  currentDataSource: QueryDataSource | undefined;
  setCurrentDataSource: (value: QueryDataSource | undefined) => void;
  dataSources: QueryDataSource[];
  dataSourceOptions: SelectData<QueryDataSourceId>;
  unqueryableOfflineIds: Set<QueryDataSourceId>;
};

function _buildDatasetSelectOptions({
  datasets,
  unqueryableOfflineIds,
}: {
  datasets: readonly Dataset.T[];
  unqueryableOfflineIds: ReadonlySet<QueryDataSourceId>;
}): DatasetSelectOption[] {
  return datasets.map((dataset) => {
    const id = dataset.id as QueryDataSourceId;
    return {
      value: id,
      label: dataset.name,
      disabled: unqueryableOfflineIds.has(id),
    };
  });
}

type BuildGroupedDataSourceOptionsParams = {
  datasets: readonly Dataset.T[] | undefined;
  concepts: readonly Concept.T[] | undefined;
  unqueryableOfflineIds: ReadonlySet<QueryDataSourceId>;
  groupLabels: Readonly<Record<DatasetSource.SourceType, string>>;
  profilesLabel: string;
};

function _buildGroupedDataSourceOptions(
  params: BuildGroupedDataSourceOptionsParams,
): SelectData<QueryDataSourceId> {
  const datasetList = params.datasets ?? [];
  const datasetBucketsByType = makeBucketMap(datasetList, {
    key: "sourceType",
  });
  if (
    datasetBucketsByType.size === 1 &&
    (!params.concepts || params.concepts.length === 0)
  ) {
    return _buildDatasetSelectOptions({
      datasets: datasetList,
      unqueryableOfflineIds: params.unqueryableOfflineIds,
    });
  }
  const groups: Array<SelectOptionGroup<QueryDataSourceId>> = [];
  datasetBucketsByType.forEach((bucketValues, bucketKey) => {
    const bucketName = params.groupLabels[bucketKey];
    if (bucketName) {
      groups.push({
        group: bucketName,
        items: _buildDatasetSelectOptions({
          datasets: bucketValues,
          unqueryableOfflineIds: params.unqueryableOfflineIds,
        }),
      });
    }
  });
  return [
    ...groups,
    {
      group: params.profilesLabel,
      items: makeSelectOptions(params.concepts ?? [], {
        valueKey: "id",
        labelKey: "name",
      }),
    },
  ];
}

function useQueryDataSourceCatalog(): QueryDataSourceCatalog {
  const workspace = useCurrentWorkspace();
  const isOnline = useIsOnline();
  const [userProfile] = useCurrentUserProfile();
  const userId = userProfile?.userId;
  const [localDatasets = []] = LocalDatasetClient.useGetAll({
    where: {
      userId: { eq: userId as UserId },
      workspaceId: { eq: workspace.id },
    },
    useQueryOptions: { enabled: !!userId },
  });
  const [datasets] = DatasetClient.useGetAll(
    where("workspace_id", "eq", workspace.id),
  );
  const [concepts] = ConceptClient.useGetAll(
    where("workspace_id", "eq", workspace.id),
  );
  const dataSources: QueryDataSource[] = useMemo(() => {
    return [...(datasets ?? []), ...(concepts ?? [])];
  }, [datasets, concepts]);

  const unqueryableOfflineIds = useMemo(() => {
    if (isOnline) {
      return new Set<QueryDataSourceId>();
    }
    const localDatasetIds = new Set(localDatasets.map(prop("datasetId")));
    return new Set(
      (datasets ?? [])
        .filter((dataset) => {
          return !localDatasetIds.has(dataset.id as Dataset.Id);
        })
        .map((dataset) => {
          return dataset.id as QueryDataSourceId;
        }),
    );
  }, [datasets, isOnline, localDatasets]);

  return { datasets, concepts, dataSources, unqueryableOfflineIds };
}

type DataSourceSelection = {
  isControlled: boolean;
  currentDataSource: QueryDataSource | undefined;
  setCurrentDataSource: (nextDataSource: QueryDataSource | undefined) => void;
};

function useDataSourceSelection(
  props: Pick<Props, "value" | "defaultValue" | "onChange">,
): DataSourceSelection {
  const isControlled = props.value !== undefined;
  const [uncontrolledDataSource, setUncontrolledDataSource] = useState<
    QueryDataSource | undefined
  >(props.defaultValue ?? undefined);
  const currentDataSource = isControlled
    ? (props.value ?? undefined)
    : uncontrolledDataSource;
  const setCurrentDataSource = (
    nextDataSource: QueryDataSource | undefined,
  ): void => {
    if (!isControlled) {
      setUncontrolledDataSource(nextDataSource);
    }
    props.onChange?.(nextDataSource ?? null);
  };
  return { isControlled, currentDataSource, setCurrentDataSource };
}

function useQueryDataSourceSelectState(
  props: Pick<Props, "value" | "defaultValue" | "onChange">,
): QueryDataSourceSelectState {
  const { t } = useLingui();
  const groupLabels = useDatasetSourceGroupLabels();
  const { isControlled, currentDataSource, setCurrentDataSource } =
    useDataSourceSelection(props);
  const { datasets, concepts, dataSources, unqueryableOfflineIds } =
    useQueryDataSourceCatalog();

  useOnBecomesDefined(dataSources, (dsources) => {
    if (
      isControlled ||
      dsources.some((ds) => {
        return ds.id === currentDataSource?.id;
      })
    ) {
      return;
    }
    setCurrentDataSource(dsources[0]);
  });

  const dataSourceOptions = useMemo(() => {
    return _buildGroupedDataSourceOptions({
      datasets,
      concepts,
      unqueryableOfflineIds,
      groupLabels,
      profilesLabel: t`Profiles`,
    });
  }, [datasets, concepts, unqueryableOfflineIds, groupLabels, t]);

  return {
    currentDataSource,
    setCurrentDataSource,
    dataSources,
    dataSourceOptions,
    unqueryableOfflineIds,
  };
}

/**
 * A select component for selecting a data source, which can be
 * a dataset or a concept.
 *
 * This component loads the list of datasets and concepts on its own.
 * This component supports controlled and uncontrolled behavior and can be used
 * with `useForm`.
 */
export function QueryDataSourceSelect({
  defaultValue,
  value,
  onChange,
  disabled: disabledProp,
  ...restSelectProps
}: Props): JSX.Element {
  const { t } = useLingui();
  const state = useQueryDataSourceSelectState({
    value,
    defaultValue,
    onChange,
  });

  return (
    <Select
      data={state.dataSourceOptions}
      label={t`Data source`}
      placeholder={t`Select a data source`}
      value={state.currentDataSource?.id ?? null}
      onChange={(newDataSourceId) => {
        state.setCurrentDataSource(
          state.dataSources.find((ds) => {
            return ds.id === newDataSourceId;
          }),
        );
      }}
      disabled={disabledProp ?? state.dataSources.length === 0}
      renderOption={({ option }) => {
        return (
          <QueryDataSourceOptionRow
            label={option.label}
            isUnqueryableOffline={state.unqueryableOfflineIds.has(
              option.value as QueryDataSourceId,
            )}
          />
        );
      }}
      {...restSelectProps}
    />
  );
}
