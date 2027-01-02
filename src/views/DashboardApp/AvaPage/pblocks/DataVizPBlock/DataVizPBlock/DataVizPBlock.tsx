import { useMemo } from "react";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { getDateColumns } from "@/components/VisualizationContainer/getDateColumns";
import { useAvaPageMetadata } from "@/views/DashboardApp/AvaPage/useAvaPageMetadata";
import { useApplyDashboardFiltersToSql } from "@/views/DashboardApp/DashboardFilterStateManager/useApplyDashboardFiltersToSql";
import { useDataQuery } from "@/views/DataExplorerApp/useDataQuery/useDataQuery";
import { makeQueryAuthFromAvaPageMetadata } from "../makeQueryAuthFromAvaPageMetadata";
import { useRefreshDataVizColumnBindings } from "../useDataVizColumnBindings/useRefreshDataVizColumnBindings";
import { useDataVizRuntimeColumnBindings } from "../useDataVizRuntimeColumnBindings/useDataVizRuntimeColumnBindings";
import { DataVizContent } from "./DataVizContent/DataVizContent";
import { useLocalFilterState } from "./useLocalFilterState";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { DataVizColumnBindingProps } from "../makeSavedColumnBindingsFromDataVizProps/makeSavedColumnBindingsFromDataVizProps";
import type { NLQuery } from "@/views/DashboardApp/AvaPage/pfields/NLQueryPField/NLQueryPField";
import type { WithPuckProps } from "@puckeditor/core";
import type { ReactElement } from "react";

/** Saved visualization with explicit legacy or stable binding ownership. */
export type Props = {
  nlQuery: NLQuery;
  vizType: AvaVizConfig.Type;
} & DataVizColumnBindingProps;

type DataVizRuntimeBindings = ReturnType<
  typeof useDataVizRuntimeColumnBindings
>;

type DataVizBlockQuery = {
  columnBindings: DataVizRuntimeBindings;
  localFilters: NonNullable<DataVizRuntimeBindings["runtime"]>["localFilters"];
  localFilterState: ReturnType<typeof useLocalFilterState>;
  result: ReturnType<typeof useDataQuery>[0];
  isLoading: boolean;
  query: ReturnType<typeof useDataQuery>[2];
};

function useDataVizBlockQuery(
  props: Readonly<WithPuckProps<Props & { id: string }>>,
): DataVizBlockQuery {
  const metadata = useAvaPageMetadata(props.puck);
  const auth = makeQueryAuthFromAvaPageMetadata(metadata);
  const columnBindings = useDataVizRuntimeColumnBindings({ props, auth });
  const localFilters = columnBindings.runtime?.localFilters ?? [];
  const localFilterState = useLocalFilterState(localFilters);
  const filteredSql = useApplyDashboardFiltersToSql({
    rawSql: props.nlQuery.rawSql,
    columns: columnBindings.schema?.columns,
    globalFilters: columnBindings.runtime?.global.resolvedFilters ?? [],
    localFilters,
    localFilterState,
  });
  const emptyQuery = useMemo(() => {
    return StructuredQuery.makeEmpty();
  }, []);
  const [result, isLoading, query] = useDataQuery({
    query: emptyQuery,
    rawSql: filteredSql,
    enabled: columnBindings.status === "ready",
    analyticsSurface: "dashboard_block",
    ...auth,
  });
  useRefreshDataVizColumnBindings({
    id: props.id,
    rawSql: props.nlQuery.rawSql,
    auth,
    expectedSql: filteredSql,
    result,
    isSuccess:
      query.isSuccess &&
      query.fetchStatus === "idle" &&
      columnBindings.status === "ready",
  });
  return {
    columnBindings,
    localFilters,
    localFilterState,
    result,
    isLoading,
    query,
  };
}

/** Renders a saved chart with its local and subscribed dashboard filters. */
export function DataVizPBlock(
  props: Readonly<WithPuckProps<Props & { id: string }>>,
): ReactElement {
  const {
    columnBindings,
    localFilters,
    localFilterState,
    result,
    isLoading,
    query,
  } = useDataVizBlockQuery(props);
  const columns = columnBindings.schema?.columns ?? [];
  const data = result?.data ?? [];
  return (
    <DataVizContent
      tileId={props.id}
      prompt={props.nlQuery.prompt}
      rawSql={props.nlQuery.rawSql}
      isLoading={isLoading || columnBindings.status === "loading"}
      columns={columns}
      rawColumns={result?.columns ?? []}
      data={data}
      dateColumns={getDateColumns(columns, data)}
      displayVizConfig={
        columnBindings.runtime?.runtimeConfig ??
        // A plugin chart's config needs its manifest, so an empty table
        // stands in for it until the bindings resolve.
        AvaVizConfigs.makeEmptyConfig(
          props.vizType === "plugin" ? "table" : props.vizType,
        )
      }
      filterProps={{
        globalFilterSubscription: props.globalFilterSubscription,
        localFilters,
      }}
      localFilterState={localFilterState}
      queryErrorMessage={
        columnBindings.error?.message ??
        (query.isError ? query.error.message : undefined)
      }
    />
  );
}
