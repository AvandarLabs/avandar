import { useManualQueryDataSourceChange } from "../../useManualQueryDataSourceChange";
import { AggregationFields } from "../AggregationFields";
import { LimitFields } from "../LimitFields/LimitFields";
import { OverwriteSqlAlert } from "../OverwriteSqlAlert/OverwriteSqlAlert";
import { SortFields } from "../SortFields";
import { SourceFields } from "../SourceFields";
import { ManualQueryFilterFields } from "./ManualQueryFilterFields";
import { ManualQueryFormLayout } from "./ManualQueryFormLayout";
import { useManualQueryFilterState } from "./useManualQueryFilterState";
import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import type { ManualQueryFormHandlers } from "../ManualQueryForm";
import type { SettingsColumnsLayout } from "@/components/SettingsColumns/SettingsColumns";
import type { SourceColumnCatalog } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  sourceCatalog: SourceColumnCatalog;
  query: StructuredQuery.Partial;
  isStructuredQueryInSync: boolean;
  handlers: ManualQueryFormHandlers;
  withinPortal: boolean;
  layout: SettingsColumnsLayout;
};

type DataSourceChangeState = ReturnType<typeof useManualQueryDataSourceChange>;

function _createSourceFieldsProps({
  props,
  dataSourceChange,
}: {
  props: Readonly<Props>;
  dataSourceChange: DataSourceChangeState;
}): ComponentProps<typeof SourceFields> {
  return {
    dataSource: props.query.dataSource,
    sourceCatalog: props.sourceCatalog,
    queryColumns: props.query.queryColumns,
    onDataSourceChange: dataSourceChange.onDataSourceChange,
    onSetColumns: (newColumns) => {
      props.handlers.onSetColumns(newColumns);
    },
    withinPortal: props.withinPortal,
  };
}

function _createAggregationFieldsProps(
  props: Readonly<Props>,
): ComponentProps<typeof AggregationFields> {
  return {
    queryColumns: props.query.queryColumns,
    aggregations: props.query.aggregations,
    onSetColumnAggregation: props.handlers.onSetColumnAggregation,
    withinPortal: props.withinPortal,
  };
}

function _createSortFieldsProps(
  props: Readonly<Props>,
): ComponentProps<typeof SortFields> {
  return {
    queryColumns: props.query.queryColumns,
    orderByColumn: props.query.orderByColumn,
    orderByDirection: props.query.orderByDirection,
    onSetOrderByColumn: props.handlers.onSetOrderByColumn,
    onSetOrderByDirection: props.handlers.onSetOrderByDirection,
    withinPortal: props.withinPortal,
  };
}

function _createLimitFieldsProps({
  props,
  dataSourceChange,
}: {
  props: Readonly<Props>;
  dataSourceChange: DataSourceChangeState;
}): ComponentProps<typeof LimitFields> {
  return {
    query: props.query,
    onSetLimit: props.handlers.onSetLimit,
    isLargeDatasetLimitHintVisible:
      dataSourceChange.isLargeDatasetLimitHintVisible,
    dismissLargeDatasetLimitHint: dataSourceChange.dismissLargeDatasetLimitHint,
  };
}

/**
 * Renders the manual query form's fields from a query and its source's
 * column catalog, and reports every edit through `handlers`. Filters are
 * bound to the catalog's column IDs once it is ready. Rendered by
 * `ControlledManualQueryForm` and `DataExplorerManualQueryForm`, which
 * supply the query and catalog from their own state.
 */
export function ManualQueryFormView(props: Readonly<Props>): ReactNode {
  const { query, sourceCatalog, isStructuredQueryInSync, handlers } = props;
  const dataSourceChange = useManualQueryDataSourceChange({ query, handlers });
  const filterState = useManualQueryFilterState({
    filters: query.filters,
    sourceCatalog,
    isStructuredQueryInSync,
    onSetFilters: handlers.onSetFilters,
  });

  return (
    <ManualQueryFormLayout
      layout={props.layout}
      hasQueryColumns={query.queryColumns.length > 0}
      overwriteAlert={
        filterState.pendingFilters ? (
          <OverwriteSqlAlert
            onOverwrite={filterState.onOverwrite}
            onDismiss={filterState.onDismiss}
          />
        ) : undefined
      }
      sourceFields={
        <SourceFields
          {..._createSourceFieldsProps({ props, dataSourceChange })}
        />
      }
      aggregationFields={
        <AggregationFields {..._createAggregationFieldsProps(props)} />
      }
      filterFields={
        <ManualQueryFilterFields
          columns={sourceCatalog.columns}
          filters={filterState.columnIdFilters}
          onChange={filterState.onFiltersChange}
        />
      }
      sortFields={<SortFields {..._createSortFieldsProps(props)} />}
      limitFields={
        <LimitFields
          {..._createLimitFieldsProps({ props, dataSourceChange })}
        />
      }
    />
  );
}
