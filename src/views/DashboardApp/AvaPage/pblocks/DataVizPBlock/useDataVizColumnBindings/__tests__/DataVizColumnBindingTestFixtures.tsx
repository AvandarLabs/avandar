import type { DataVizColumnBindingsOptions } from "../../DataVizColumnBindings";

type Props = { children: ReactNode };

import { AvaQueryProvider } from "@avandar/query-hooks";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { makeProjectionDescriptorsFromSql } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromSql/makeProjectionDescriptorsFromSql";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
import { applyDashboardFiltersToSql } from "@/views/DashboardApp/DashboardFilterStateManager/applyDashboardFiltersToSql/applyDashboardFiltersToSql";
import { makeColumnBindingsFromDashboardFilters } from "@/views/DashboardApp/DashboardFilterStateManager/makeColumnBindingsFromDashboardFilters/makeColumnBindingsFromDashboardFilters";
import { useDataVizColumnBindings } from "../useDataVizColumnBindings";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { StructuredQueryAuth } from "@/clients/queries/runStructuredQuery/runStructuredQuery.types";
import type { ReactNode } from "react";

const { runQuery, reportError } = vi.hoisted<{
  runQuery: ReturnType<typeof vi.fn>;
  reportError: ReturnType<typeof vi.fn>;
}>(() => {
  return { runQuery: vi.fn(), reportError: vi.fn() };
});

vi.mock("@/clients/queries/runStructuredQuery/runStructuredQuery", () => {
  return { runStructuredQuery: runQuery };
});

const AUTH: StructuredQueryAuth = {
  auth: "workspace",
  workspaceId: uuid<Workspace.Id>(),
};

const DASHBOARD = uuid<Dashboard.Id>();

const OPTIONS: DataVizColumnBindingsOptions = {
  scopeKey: "block-a",
  rawSql: " SELECT region FROM sales; ",
  initialRegistry: undefined,
  auth: AUTH,
  projections: [],
};

function _createResult(name: string = "region"): QueryResult.T {
  return {
    ...QueryResult.makeEmpty(),
    columns: [{ name, dataType: "varchar" }],
  };
}

function _deferred(): {
  promise: Promise<QueryResult.T>;
  resolve: (value: QueryResult.T) => void;
  reject: (error: Error) => void;
} {
  let resolve!: (value: QueryResult.T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<QueryResult.T>(
    (resolvePromise, rejectPromise) => {
      resolve = resolvePromise;
      reject = rejectPromise;
    },
  );
  return { promise, resolve, reject };
}

function _createWrapper(): (props: Readonly<Props>) => ReactNode {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: Readonly<Props>) => {
    return (
      <QueryClientProvider client={client}>
        <AvaQueryProvider onError={reportError}>{children}</AvaQueryProvider>
      </QueryClientProvider>
    );
  };
}

beforeEach(() => {
  runQuery.mockReset();
  reportError.mockReset();
  runQuery.mockResolvedValue(_createResult());
});
/**
 * Mocks `runStructuredQuery` and the query error reporter, resets them before
 * each test, and bundles the options, results, and wrapper the
 * `useDataVizColumnBindings` tests render the hook with. Used only by those
 * tests.
 */
export const DataVizColumnBindingTestFixtures = {
  /** UUID used by the use data viz column bindings test assertions. */
  uuid,
  /** Makes projection descriptors from SQL. */
  makeProjectionDescriptorsFromSql,
  /**
   * Reconcile query result column bindings used by the use data viz column
   * bindings test assertions.
   */
  reconcileQueryResultColumnBindings,
  /** Applys dashboard filters to SQL. */
  applyDashboardFiltersToSql,
  /** Makes column bindings from dashboard filters. */
  makeColumnBindingsFromDashboardFilters,
  /** Act used by the use data viz column bindings test assertions. */
  act,
  /** Renders hook. */
  renderHook,
  /** Waits for. */
  waitFor,
  /** Expect used by the use data viz column bindings test assertions. */
  expect,
  /** It used by the use data viz column bindings test assertions. */
  it,
  /** Provides data viz column bindings to calling components. */
  useDataVizColumnBindings,
  /** Runs query. */
  runQuery,
  /** Report error used by the use data viz column bindings test assertions. */
  reportError,
  /** Auth used by the use data viz column bindings test assertions. */
  AUTH,
  /** Dashboard used by the use data viz column bindings test assertions. */
  DASHBOARD,
  /** Options used by the use data viz column bindings test assertions. */
  OPTIONS,
  /** Creates result. */
  _createResult,
  /** Deferred used by the use data viz column bindings test assertions. */
  _deferred,
  /** Creates wrapper. */
  _createWrapper,
};
