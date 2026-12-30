import type { Props as DataVizProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import type { DataPageFilterRecord } from "@/views/DataPagesApp/DataPageFilterStateManager/DataPageFilterStateManager";

type Props = { children: ReactNode };

import { AvaQueryProvider } from "@avandar/query-hooks";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { DataPageConfigs } from "$/models/DataPage/DataPageConfig/DataPageConfigs";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { makeProjectionDescriptorsFromSql } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromSql/makeProjectionDescriptorsFromSql";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
import { DataVizColumnBindings } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizColumnBindings";
import { makeRuntimeColumnBindingsFromDataVizProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/makeSavedColumnBindingsFromDataVizProps/makeRuntimeColumnBindingsFromDataVizProps";
import { useDataVizRuntimeColumnBindings } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/useDataVizRuntimeColumnBindings/useDataVizRuntimeColumnBindings";
import { DataPageColumnBindingPreparation } from "@/views/DataPagesApp/AvaPage/utils/DataPageColumnBindingPreparation/DataPageColumnBindingPreparation";
import { applyDataPageFiltersToSql } from "@/views/DataPagesApp/DataPageFilterStateManager/applyDataPageFiltersToSql/applyDataPageFiltersToSql";
import { withDuckDb } from "../../../../tests/integration/queries/executedDuckDb";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { StructuredQueryAuth } from "@/clients/queries/runStructuredQuery/runStructuredQuery.types";
import type { ReactNode } from "react";

const mocks = vi.hoisted<{
  runQuery: ReturnType<typeof vi.fn>;
  filtersById: Record<
    string,
    import("@/views/DataPagesApp/DataPageFilterStateManager/DataPageFilterStateManager").DataPageFilterRecord
  >;
}>(() => {
  return { runQuery: vi.fn(), filtersById: {} };
});

vi.mock("@/clients/queries/runStructuredQuery/runStructuredQuery", () => {
  return {
    runStructuredQuery: mocks.runQuery,
  };
});

vi.mock(
  "@/views/DataPagesApp/DataPageFilterStateManager/DataPageFilterStateManager",
  () => {
    return {
      DataPageFilterStateManager: {
        useState: () => {
          return { filtersById: mocks.filtersById };
        },
      },
    };
  },
);

const FILTER: DataPageFilterRecord = {
  filterId: "filter",
  columnName: "region",
  label: "Region",
  operator: "equals" as const,
  value: "North",
};

const AUTH: StructuredQueryAuth = {
  auth: "workspace",
  workspaceId: "workspace" as Workspace.Id,
};

const SQL = "SELECT region FROM sales_a";

function _createProps(id: string): DataVizProps & { id: string } {
  const columns: QueryResult.Column[] = [
    { name: "region", dataType: "varchar" },
  ];
  const schema = reconcileQueryResultColumnBindings({
    scopeKey: id,
    sqlKey: SQL,
    columns,
    projections: makeProjectionDescriptorsFromSql({ sql: SQL, columns }),
    previous: undefined,
  });
  return {
    id,
    columnBindingVersion: 1,
    columnBindings: schema.registry,
    globalFilterTargets: {},
    nlQuery: { rawSql: SQL, prompt: "", generations: [] },
    vizType: "table",
    vizConfig: { vizType: "table" },
    localFilters: [],
    globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
  };
}

function _createWrapper(
  client: QueryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }),
): (props: Readonly<Props>) => ReactNode {
  return ({ children }: Readonly<Props>) => {
    return (
      <QueryClientProvider client={client}>
        <AvaQueryProvider onError={vi.fn()}>{children}</AvaQueryProvider>
      </QueryClientProvider>
    );
  };
}

beforeEach(() => {
  mocks.filtersById = { filter: FILTER };
  mocks.runQuery.mockImplementation(async ({ rawSql }: { rawSql: string }) => {
    return {
      ...QueryResult.makeEmpty(),
      columns: [
        {
          name: rawSql.includes("territory") ? "territory" : "region",
          dataType: "varchar",
        },
      ],
    };
  });
});
/**
 * Mocks `runStructuredQuery` and the data page filter state, and bundles a
 * column ID chart, a region filter, and a query wrapper for tests of which
 * column a data page filter binds to. Used only by the data page filter
 * target ownership and reopen tests.
 */
export const DataPageFilterColumnBindingTestFixtures = {
  /** Data page configs used by the data page app test assertions. */
  DataPageConfigs,
  /** With duck db used by the data page app test assertions. */
  withDuckDb,
  /** Data viz column bindings used by the data page app test assertions. */
  DataVizColumnBindings,
  /** Applys data page filters to SQL. */
  applyDataPageFiltersToSql,
  /** Query client used by the data page app test assertions. */
  QueryClient,
  /** Renders hook. */
  renderHook,
  /** Waits for. */
  waitFor,
  /** Expect used by the data page app test assertions. */
  expect,
  /** It used by the data page app test assertions. */
  it,
  /**
   * Data page column binding preparation used by the data page app test
   * assertions.
   */
  DataPageColumnBindingPreparation,
  /** Makes runtime column bindings from data viz props. */
  makeRuntimeColumnBindingsFromDataVizProps,
  /** Provides data viz runtime column bindings to calling components. */
  useDataVizRuntimeColumnBindings,
  /** Filter used by the data page app test assertions. */
  FILTER,
  /** Auth used by the data page app test assertions. */
  AUTH,
  /** SQL used by the data page app test assertions. */
  SQL,
  /** Creates props. */
  _createProps,
  /** Creates wrapper. */
  _createWrapper,
};
