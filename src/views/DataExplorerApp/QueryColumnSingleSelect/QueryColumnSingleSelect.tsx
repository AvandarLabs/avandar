import { Model } from "@avandar/models";
import { makeSelectOptions, Select } from "@avandar/ui";
import { makeIdLookupMap, prop, where } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useUncontrolled } from "@mantine/hooks";
import { useEffect, useMemo } from "react";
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

type BuildSingleSelectOptionsOptions = {
  datasetColumns: readonly DatasetColumn.T[] | undefined;
  conceptAttributes: readonly ConceptAttribute.T[] | undefined;
  currentSelectedColumn: QueryColumnRead | null;
  isColumnSelectable: ((column: QueryColumnRead) => boolean) | undefined;
};

function _buildSingleSelectOptions(
  params: BuildSingleSelectOptionsOptions,
): SingleSelectOptions {
  const {
    datasetColumns,
    conceptAttributes,
    currentSelectedColumn,
    isColumnSelectable,
  } = params;
  const allQueryColumns = [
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
  const queryColumns = isColumnSelectable
    ? allQueryColumns.filter(isColumnSelectable)
    : allQueryColumns;
  return {
    selectableOptions: makeSelectOptions(queryColumns, {
      valueFn: prop("id"),
      labelFn: prop("baseColumn.name"),
    }),
    queryColumnLookup: makeIdLookupMap(queryColumns),
  };
}

function useSingleSelectColumnOptions(params: {
  dataSourceId: Model.TypedId<QueryDataSource> | undefined;
  currentSelectedColumn: QueryColumnRead | null;
  isColumnSelectable: ((column: QueryColumnRead) => boolean) | undefined;
}): SingleSelectOptions & { isLoading: boolean } {
  const { dataSourceId, currentSelectedColumn, isColumnSelectable } = params;
  const [datasetColumns, isLoadingDatasetColumns] =
    DatasetColumnClient.useGetAll({
      ...where("dataset_id", "eq", dataSourceId?.id),
      useQueryOptions: {
        usePreviousDataAsPlaceholder: true,
        enabled: Model.isOfModelType(dataSourceId, "Dataset"),
      },
    });
  const [conceptAttributes, isLoadingConceptAttributes] =
    ConceptAttributeClient.useGetAll({
      ...where("concept_id", "eq", dataSourceId?.id),
      useQueryOptions: {
        enabled: Model.isOfModelType(dataSourceId, "Concept"),
        usePreviousDataAsPlaceholder: true,
      },
    });

  const options = useMemo(() => {
    return _buildSingleSelectOptions({
      datasetColumns,
      conceptAttributes,
      currentSelectedColumn,
      isColumnSelectable,
    });
  }, [
    currentSelectedColumn,
    datasetColumns,
    conceptAttributes,
    isColumnSelectable,
  ]);

  return {
    isLoading: isLoadingDatasetColumns || isLoadingConceptAttributes,
    ...options,
  };
}

function useClearInvalidColumnSelection(params: {
  queryColumnLookup: ReadonlyMap<QueryColumnId, QueryColumnRead>;
  currentSelectedColumn: QueryColumnRead | null;
  setCurrentSelectedColumn: (value: QueryColumnRead | null) => void;
}): void {
  const { queryColumnLookup, currentSelectedColumn, setCurrentSelectedColumn } =
    params;
  // Drop the selection when available columns change and it is no longer valid.
  useEffect(() => {
    const columns = [...queryColumnLookup.values()];
    const matchingColumn = columns.find((col) => {
      return col.baseColumn.id === currentSelectedColumn?.baseColumn.id;
    });
    if (currentSelectedColumn && !matchingColumn) {
      setCurrentSelectedColumn(null);
    }
  }, [queryColumnLookup, currentSelectedColumn, setCurrentSelectedColumn]);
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
  const { isLoading, selectableOptions, queryColumnLookup } =
    useSingleSelectColumnOptions({
      dataSourceId: own.dataSourceId,
      currentSelectedColumn,
      isColumnSelectable: own.isColumnSelectable,
    });
  useClearInvalidColumnSelection({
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
