import { makeSelectOptions } from "@avandar/ui";
import { isNonNullish, makeIdLookupMap, prop, propEq } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import {
  MultiSelect,
  defaultOptionsFilter,
  isOptionsGroup,
} from "@mantine/core";
import { useUncontrolled } from "@mantine/hooks";
import { matchSorter } from "match-sorter";
import { useMemo } from "react";
import { uuid } from "$/lib/uuid";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { useSourceColumnCatalog } from "@/views/DataExplorerApp/useSourceColumnCatalog/useSourceColumnCatalog";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";
import type { SourceColumnCatalog } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";
import type {
  ComboboxItem,
  ComboboxParsedItem,
  MultiSelectProps,
  OptionsFilter,
} from "@mantine/core";
import type { ReactNode } from "react";

/**
 * Maps parsed combobox option values to their items, including group items.
 * Use it, for example, to retrieve options for matched column IDs in a filter.
 */
function _optionByValueFromParsed(
  options: ComboboxParsedItem[],
): Map<string, ComboboxItem> {
  const entries = options.flatMap((item) => {
    if (isOptionsGroup(item)) {
      return item.items.map((subItem) => {
        return [subItem.value, subItem] as const;
      });
    }
    return [[item.value, item] as const];
  });
  return new Map(entries);
}

type Props = {
  label: ReactNode;
  placeholder: string;
  dataSourceId?: QueryDataSource.TypedId;
  sourceCatalog?: SourceColumnCatalog;
  value?: readonly QueryColumn.T[];
  defaultValue?: readonly QueryColumn.T[];
  onChange?: (fields: readonly QueryColumn.T[]) => void;
} & Omit<MultiSelectProps, "value" | "defaultValue" | "onChange">;

function _mergeSelectedAndCatalogColumns({
  currentSelectedColumns,
  catalogColumns,
}: {
  currentSelectedColumns: readonly QueryColumn.T[];
  catalogColumns: readonly QueryColumn.T[];
}): QueryColumn.T[] {
  const selectedColumns = currentSelectedColumns.flatMap((selected) => {
    const source = catalogColumns.find((column) => {
      return (
        column.baseColumn.__type === selected.baseColumn.__type &&
        column.baseColumn.id === selected.baseColumn.id
      );
    });
    return source
      ? [
          QueryColumn.refreshFromSourceColumn({
            column: selected,
            sourceColumn: source,
          }),
        ]
      : [];
  });
  const unselectedSources = catalogColumns.filter((source) => {
    return !selectedColumns.some((selected) => {
      return (
        selected.baseColumn.__type === source.baseColumn.__type &&
        selected.baseColumn.id === source.baseColumn.id
      );
    });
  });
  return [...selectedColumns, ...unselectedSources];
}

function _createMatchColumnFilter(
  queryColumns: readonly QueryColumn.T[],
): OptionsFilter {
  return ({ options, search, limit }) => {
    const trimmedSearch = search.trim();
    if (trimmedSearch === "") {
      return defaultOptionsFilter({
        options,
        search,
        limit,
      }) as Array<ComboboxParsedItem<string>>;
    }
    const optionByValue = _optionByValueFromParsed(options);
    const matchedColumns = matchSorter(queryColumns, trimmedSearch, {
      keys: [
        (column) => {
          return column.baseColumn.name;
        },
      ],
    });
    return matchedColumns
      .map((column) => {
        return optionByValue.get(column.id);
      })
      .filter(isNonNullish)
      .slice(0, limit) as Array<ComboboxParsedItem<string>>;
  };
}

function _resolveSelectedColumnsFromIds(params: {
  newColumnIds: readonly string[];
  queryColumnLookup: ReadonlyMap<QueryColumn.Id, QueryColumn.T>;
  currentSelectedColumns: readonly QueryColumn.T[];
}): QueryColumn.T[] {
  const { newColumnIds, queryColumnLookup, currentSelectedColumns } = params;
  return newColumnIds
    .map((columnId) => {
      const column = queryColumnLookup.get(columnId as QueryColumn.Id);
      if (!column || currentSelectedColumns.some(propEq("id", column.id))) {
        return column;
      }
      return { ...column, id: uuid<QueryColumn.Id>() };
    })
    .filter(isNonNullish);
}

type QueryColumnMultiSelectOptions = {
  isLoading: boolean;
  selectableOptions: ComboboxItem[];
  queryColumnLookup: Map<QueryColumn.Id, QueryColumn.T>;
  matchColumnFilter: OptionsFilter;
  selectedColumnIds: QueryColumn.Id[];
};

type OwnMultiSelectPropKeys =
  | "label"
  | "placeholder"
  | "dataSourceId"
  | "sourceCatalog"
  | "value"
  | "defaultValue"
  | "onChange";

type SplitMultiSelectProps = {
  own: Pick<Props, OwnMultiSelectPropKeys> & {
    disabledProp: Props["disabled"];
  };
  restMultiSelectProps: Omit<Props, OwnMultiSelectPropKeys | "disabled">;
};

function useQueryColumnMultiSelectOptions(params: {
  dataSourceId: QueryDataSource.TypedId | undefined;
  sourceCatalog: SourceColumnCatalog | undefined;
  currentSelectedColumns: readonly QueryColumn.T[];
}): QueryColumnMultiSelectOptions {
  const { dataSourceId, sourceCatalog, currentSelectedColumns } = params;
  const fallbackCatalog = useSourceColumnCatalog(
    sourceCatalog ? undefined : dataSourceId,
  );
  const catalog = sourceCatalog ?? fallbackCatalog;
  const queryColumns = useMemo(() => {
    return _mergeSelectedAndCatalogColumns({
      currentSelectedColumns,
      catalogColumns: catalog.columns,
    });
  }, [currentSelectedColumns, catalog.columns]);
  const { selectableOptions, queryColumnLookup } = useMemo(() => {
    return {
      selectableOptions: makeSelectOptions(queryColumns, {
        valueKey: "id",
        labelFn: prop("baseColumn.name"),
      }),
      queryColumnLookup: makeIdLookupMap(queryColumns),
    };
  }, [queryColumns]);
  const matchColumnFilter = useMemo(() => {
    return _createMatchColumnFilter(queryColumns);
  }, [queryColumns]);
  const selectedColumnIds = useMemo(() => {
    return currentSelectedColumns
      .filter((column) => {
        return queryColumnLookup.has(column.id);
      })
      .map(prop("id"));
  }, [currentSelectedColumns, queryColumnLookup]);
  return {
    isLoading: catalog.status === "loading",
    selectableOptions,
    queryColumnLookup,
    matchColumnFilter,
    selectedColumnIds,
  };
}

function _splitMultiSelectProps(props: Props): SplitMultiSelectProps {
  const {
    label,
    placeholder,
    dataSourceId,
    sourceCatalog,
    value,
    defaultValue,
    onChange,
    disabled: disabledProp,
    ...restMultiSelectProps
  } = props;
  return {
    own: {
      label,
      placeholder,
      dataSourceId,
      sourceCatalog,
      value,
      defaultValue,
      onChange,
      disabledProp,
    },
    restMultiSelectProps,
  };
}

/** Multi-select combobox for picking columns from a Data Explorer source. */
export function QueryColumnMultiSelect(props: Props): JSX.Element {
  const { own, restMultiSelectProps } = _splitMultiSelectProps(props);
  const { t } = useLingui();
  const [currentSelectedColumns, setCurrentSelectedColumns] = useUncontrolled<
    readonly QueryColumn.T[]
  >({
    value: own.value,
    defaultValue: own.defaultValue,
    onChange: own.onChange,
    finalValue: [],
  });
  const options = useQueryColumnMultiSelectOptions({
    dataSourceId: own.dataSourceId,
    sourceCatalog: own.sourceCatalog,
    currentSelectedColumns,
  });

  return (
    <MultiSelect
      searchable
      clearable
      label={own.label}
      placeholder={options.isLoading ? t`Loading datasets...` : own.placeholder}
      data={options.selectableOptions}
      disabled={
        own.disabledProp ??
        (!options.isLoading && options.selectableOptions.length === 0)
      }
      value={options.selectedColumnIds}
      onChange={(newColumnIds) => {
        setCurrentSelectedColumns(
          _resolveSelectedColumnsFromIds({
            newColumnIds,
            queryColumnLookup: options.queryColumnLookup,
            currentSelectedColumns,
          }),
        );
      }}
      nothingFoundMessage={t`No fields`}
      {...restMultiSelectProps}
      filter={options.matchColumnFilter}
    />
  );
}
