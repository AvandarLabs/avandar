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
  const { datasetColumns, conceptAttributes, currentSelectedColumn } = params;
  return [
    ...(datasetColumns ?? []).map((col) => {
      return col.id === currentSelectedColumn?.baseColumn.id
        ? currentSelectedColumn
        : QueryColumnModule.makeFromDatasetColumn(col);
    }),
    ...QueryColumnModule.makeFromConceptAttributes(conceptAttributes ?? []).map(
      (column) => {
        return column.baseColumn.id === currentSelectedColumn?.baseColumn.id
          ? QueryColumnModule.refreshFromSourceColumn({
              column: currentSelectedColumn,
              sourceColumn: column,
            })
          : column;
      },
    ),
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
  // Until the source's columns load, the selection cannot be checked against
  // them. Offer it as is, so the select shows its name instead of going blank.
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

function _isSourceReady(params: {
  dataSourceId: Model.TypedId<QueryDataSource> | undefined;
  datasetQuery: Readonly<{ isSuccess: boolean }>;
  conceptQuery: Readonly<{ isSuccess: boolean }>;
}): boolean {
  const { dataSourceId, datasetQuery, conceptQuery } = params;
  return match(dataSourceId?.__type)
    .with("Dataset", () => {
      return datasetQuery.isSuccess;
    })
    .with("Concept", () => {
      return conceptQuery.isSuccess;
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
  const isDataset = Model.isOfModelType(dataSourceId, "Dataset");
  const isConcept = Model.isOfModelType(dataSourceId, "Concept");
  const [datasetColumns, isLoadingDatasetColumns, datasetQuery] =
    DatasetColumnClient.useGetAll({
      ...where("dataset_id", "eq", dataSourceId?.id),
      useQueryOptions: { enabled: isDataset },
    });
  const [conceptAttributes, isLoadingConceptAttributes, conceptQuery] =
    ConceptAttributeClient.useGetAll({
      ...where("concept_id", "eq", dataSourceId?.id),
      useQueryOptions: { enabled: isConcept },
    });
  const isReady = _isSourceReady({ dataSourceId, datasetQuery, conceptQuery });

  // Only the selected source's columns count. A query for the other kind of
  // source can still hold columns from before the source changed.
  const sourceDatasetColumns = isDataset ? datasetColumns : undefined;
  const sourceConceptAttributes = isConcept ? conceptAttributes : undefined;
  const options = useMemo(() => {
    return _buildSingleSelectOptions({
      datasetColumns: sourceDatasetColumns,
      conceptAttributes: sourceConceptAttributes,
      currentSelectedColumn,
      isColumnSelectable,
      isReady,
    });
  }, [
    currentSelectedColumn,
    sourceDatasetColumns,
    sourceConceptAttributes,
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
  // Drop the selection once the source's columns have loaded without it. Do
  // not drop it while they are loading or after they failed to load: an empty
  // list then says nothing about the column, and clearing it would erase a
  // saved choice, such as a map layer's coordinate columns, on mount.
  useEffect(() => {
    if (!isReady || !currentSelectedColumn) {
      return;
    }
    const hasMatchingColumn = [...queryColumnLookup.values()].some((column) => {
      return _isSameBaseColumn({
        first: column,
        second: currentSelectedColumn,
      });
    });
    if (!hasMatchingColumn) {
      setCurrentSelectedColumn(null);
    }
  }, [
    isReady,
    queryColumnLookup,
    currentSelectedColumn,
    setCurrentSelectedColumn,
  ]);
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
