import { Model } from "@avandar/models";
import { makeSelectOptions, Select } from "@avandar/ui";
import { makeIdLookupMap, prop, where } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useUncontrolled } from "@mantine/hooks";
import { useEffect, useMemo } from "react";
import { match } from "ts-pattern";
import { QueryColumn as QueryColumnModule } from "$/models/queries/QueryColumn/QueryColumn";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { ConceptAttributeClient } from "@/clients/ontology/ConceptAttributeClient";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type {
  QueryColumnId,
  QueryColumnRead,
} from "$/models/queries/QueryColumn/QueryColumn.types";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource.types";
import type { SelectProps } from "@avandar/ui";
import type { ReactNode } from "react";

type Props = {
  label: ReactNode;
  placeholder: string;
  dataSourceId?: Model.TypedId<QueryDataSource>;
  value?: QueryColumnRead | null;
  defaultValue?: QueryColumnRead | null;
  onChange?: (field: QueryColumnRead | null) => void;
  /**
   * Whether a column can be picked. Omit it to offer every column. Use it to
   * keep out a column an operation fails on, for example a list.
   */
  isColumnSelectable?: (column: QueryColumnRead) => boolean;
} & Omit<SelectProps<QueryColumnId>, "value" | "defaultValue" | "onChange">;

type SingleSelectOptions = {
  selectableOptions: Array<{ value: QueryColumnId; label: string }>;
  queryColumnLookup: Map<QueryColumnId, QueryColumnRead>;
};

type OwnSingleSelectPropKeys =
  | "label"
  | "placeholder"
  | "dataSourceId"
  | "value"
  | "defaultValue"
  | "onChange"
  | "isColumnSelectable";

type SplitSingleSelectProps = {
  own: Pick<Props, OwnSingleSelectPropKeys>;
  selectProps: Omit<Props, OwnSingleSelectPropKeys>;
};

type ColumnsQueryStatus = {
  data: readonly unknown[] | undefined;
  isSuccess: boolean;
  fetchStatus: "fetching" | "paused" | "idle";
};

// Refetch on mount and on source changes before validating a selection.
// A fresh-looking cached list can predate a saved column.
const COLUMN_QUERY_OPTIONS = { ...ALWAYS_REFETCH_ON_MOUNT, staleTime: 0 };

type BuildSingleSelectOptionsParams = {
  datasetColumns: readonly DatasetColumn.T[] | undefined;
  conceptAttributes: readonly ConceptAttribute.T[] | undefined;
  currentSelectedColumn: QueryColumnRead | null;
  isColumnSelectable: ((column: QueryColumnRead) => boolean) | undefined;
  isReady: boolean;
};

function _isSameBaseColumn({
  first,
  second,
}: Readonly<{ first: QueryColumnRead; second: QueryColumnRead }>): boolean {
  return (
    first.baseColumn.__type === second.baseColumn.__type &&
    first.baseColumn.id === second.baseColumn.id
  );
}

function _buildLoadedQueryColumns(
  params: Readonly<
    Omit<BuildSingleSelectOptionsParams, "isColumnSelectable" | "isReady">
  >,
): QueryColumnRead[] {
  const {
    datasetColumns = [],
    conceptAttributes = [],
    currentSelectedColumn,
  } = params;
  const datasetQueryColumns = datasetColumns.map((datasetColumn) => {
    return QueryColumnModule.makeFromDatasetColumn(datasetColumn);
  });
  const conceptQueryColumns =
    QueryColumnModule.makeFromConceptAttributes(conceptAttributes);
  if (!currentSelectedColumn) {
    return [...datasetQueryColumns, ...conceptQueryColumns];
  }
  // The selected column keeps its own id, so the select still matches it.
  return [
    ...datasetQueryColumns.map((column) => {
      return _isSameBaseColumn({ first: column, second: currentSelectedColumn })
        ? currentSelectedColumn
        : column;
    }),
    ...conceptQueryColumns.map((column) => {
      return _isSameBaseColumn({ first: column, second: currentSelectedColumn })
        ? QueryColumnModule.refreshFromSourceColumn({
            column: currentSelectedColumn,
            sourceColumn: column,
          })
        : column;
    }),
  ];
}

function _buildSingleSelectOptions(
  params: Readonly<BuildSingleSelectOptionsParams>,
): SingleSelectOptions {
  const { currentSelectedColumn, isColumnSelectable, isReady } = params;
  const loadedColumns = _buildLoadedQueryColumns(params);
  const selectableColumns = isColumnSelectable
    ? loadedColumns.filter(isColumnSelectable)
    : loadedColumns;
  // Until the source's columns can rule the selection out, offer it as is, so
  // the select shows its name instead of going blank.
  const shouldOfferSelection =
    !isReady &&
    currentSelectedColumn !== null &&
    !selectableColumns.some((column) => {
      return _isSameBaseColumn({
        first: column,
        second: currentSelectedColumn,
      });
    });
  const queryColumns = shouldOfferSelection
    ? [...selectableColumns, currentSelectedColumn]
    : selectableColumns;
  return {
    selectableOptions: makeSelectOptions(queryColumns, {
      valueFn: prop("id"),
      labelFn: prop("baseColumn.name"),
    }),
    queryColumnLookup: makeIdLookupMap(queryColumns),
  };
}

function _hasSettledColumns(query: Readonly<ColumnsQueryStatus>): boolean {
  // Only a finished, successful fetch that found columns can show that a
  // column is gone. A cached list can predate the column until the source's
  // refetch settles, and a refetch paused offline or in a hidden tab has not
  // settled. An empty list proves nothing: row-level security returns no
  // columns, rather than an error, to a user who cannot read the source.
  return (
    query.isSuccess &&
    query.fetchStatus === "idle" &&
    (query.data?.length ?? 0) > 0
  );
}

function _isSourceReady(params: {
  dataSourceId: Model.TypedId<QueryDataSource> | undefined;
  datasetQuery: Readonly<ColumnsQueryStatus>;
  conceptQuery: Readonly<ColumnsQueryStatus>;
}): boolean {
  const { dataSourceId, datasetQuery, conceptQuery } = params;
  return match(dataSourceId?.__type)
    .with("Dataset", () => {
      return _hasSettledColumns(datasetQuery);
    })
    .with("Concept", () => {
      return _hasSettledColumns(conceptQuery);
    })
    .with(undefined, () => {
      return true;
    })
    .exhaustive();
}

function useSingleSelectColumnOptions(params: {
  dataSourceId: Model.TypedId<QueryDataSource> | undefined;
  currentSelectedColumn: QueryColumnRead | null;
  isColumnSelectable: ((column: QueryColumnRead) => boolean) | undefined;
}): SingleSelectOptions & { isLoading: boolean; isReady: boolean } {
  const { dataSourceId, currentSelectedColumn, isColumnSelectable } = params;
  const [datasetColumns, isLoadingDatasetColumns, datasetQuery] =
    DatasetColumnClient.useGetAll({
      ...where("dataset_id", "eq", dataSourceId?.id),
      useQueryOptions: {
        ...COLUMN_QUERY_OPTIONS,
        enabled: Model.isOfModelType(dataSourceId, "Dataset"),
      },
    });
  const [conceptAttributes, isLoadingConceptAttributes, conceptQuery] =
    ConceptAttributeClient.useGetAll({
      ...where("concept_id", "eq", dataSourceId?.id),
      useQueryOptions: {
        ...COLUMN_QUERY_OPTIONS,
        enabled: Model.isOfModelType(dataSourceId, "Concept"),
      },
    });
  const isReady = _isSourceReady({ dataSourceId, datasetQuery, conceptQuery });
  const options = useMemo(() => {
    return _buildSingleSelectOptions({
      datasetColumns,
      conceptAttributes,
      currentSelectedColumn,
      isColumnSelectable,
      isReady,
    });
  }, [
    currentSelectedColumn,
    datasetColumns,
    conceptAttributes,
    isColumnSelectable,
    isReady,
  ]);
  return {
    isLoading: isLoadingDatasetColumns || isLoadingConceptAttributes,
    isReady,
    ...options,
  };
}

function useClearInvalidColumnSelection(params: {
  isReady: boolean;
  queryColumnLookup: ReadonlyMap<QueryColumnId, QueryColumnRead>;
  currentSelectedColumn: QueryColumnRead | null;
  setCurrentSelectedColumn: (value: QueryColumnRead | null) => void;
}): void {
  const {
    isReady,
    queryColumnLookup,
    currentSelectedColumn,
    setCurrentSelectedColumn,
  } = params;
  // Drop the selection only once the source's columns rule it out. Dropping
  // it sooner, such as while they load, would erase a saved choice like a map
  // layer's coordinate columns the moment the select mounts.
  useEffect(
    function clearUnavailableColumn() {
      if (!isReady || !currentSelectedColumn) {
        return;
      }
      const hasMatchingColumn = [...queryColumnLookup.values()].some(
        (column) => {
          return _isSameBaseColumn({
            first: column,
            second: currentSelectedColumn,
          });
        },
      );
      if (!hasMatchingColumn) {
        setCurrentSelectedColumn(null);
      }
    },
    [
      isReady,
      queryColumnLookup,
      currentSelectedColumn,
      setCurrentSelectedColumn,
    ],
  );
}

function _splitSingleSelectProps(props: Props): SplitSingleSelectProps {
  const {
    label,
    placeholder,
    dataSourceId,
    value,
    defaultValue,
    onChange,
    isColumnSelectable,
    ...selectProps
  } = props;
  return {
    own: {
      label,
      placeholder,
      dataSourceId,
      value,
      defaultValue,
      onChange,
      isColumnSelectable,
    },
    selectProps,
  };
}

/** Single-select combobox for picking one column from a data source. */
export function QueryColumnSingleSelect(props: Props): JSX.Element {
  const { own, selectProps } = _splitSingleSelectProps(props);
  const { t } = useLingui();
  const [currentSelectedColumn, setCurrentSelectedColumn] =
    useUncontrolled<QueryColumnRead | null>({
      value: own.value,
      defaultValue: own.defaultValue,
      onChange: own.onChange,
      finalValue: null,
    });
  const { isLoading, isReady, selectableOptions, queryColumnLookup } =
    useSingleSelectColumnOptions({
      dataSourceId: own.dataSourceId,
      currentSelectedColumn,
      isColumnSelectable: own.isColumnSelectable,
    });
  useClearInvalidColumnSelection({
    isReady,
    queryColumnLookup,
    currentSelectedColumn,
    setCurrentSelectedColumn,
  });

  return (
    <Select
      searchable
      clearable
      label={own.label}
      placeholder={isLoading ? t`Loading datasets...` : own.placeholder}
      data={selectableOptions}
      value={currentSelectedColumn?.id ?? null}
      onChange={(newColumnId) => {
        const newSelectedColumn = newColumnId
          ? (queryColumnLookup.get(newColumnId as QueryColumnId) ?? null)
          : null;
        setCurrentSelectedColumn(newSelectedColumn);
      }}
      nothingFoundMessage={t`No fields`}
      {...selectProps}
    />
  );
}
