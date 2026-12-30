import { DataPageFilterColumnBindingTestFixtures } from "./DataPageFilterColumnBindingTestFixtures";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { StructuredQueryAuth } from "@/clients/queries/runStructuredQuery/runStructuredQuery.types";
import type { Props } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";

const {
  withDuckDb,
  applyDataPageFiltersToSql,
  QueryClient,
  renderHook,
  waitFor,
  expect,
  it,
  DataPageColumnBindingPreparation,
  useDataVizRuntimeColumnBindings,
  FILTER,
  AUTH,
  SQL,
  _createProps,
  _createWrapper,
} = DataPageFilterColumnBindingTestFixtures;

it.each(["owner", "workspace", "revision", "auth"])(
  "scopes target memory to the %s and saves only its own identity",
  async (scope) => {
    const first = _createProps("chart-a");
    const second = _createProps(scope === "owner" ? "chart-b" : "chart-a");
    const initialAuth: StructuredQueryAuth =
      scope === "revision"
        ? {
            auth: "public",
            publicAvaPageId: "data_page" as DataPage.Id,
            snapshotRevision: "one",
          }
        : AUTH;
    const changedAuth: StructuredQueryAuth =
      scope === "revision"
        ? ({ ...initialAuth, snapshotRevision: "two" } as StructuredQueryAuth)
        : scope === "auth"
          ? {
              auth: "public",
              publicAvaPageId: "data_page" as DataPage.Id,
              snapshotRevision: "one",
            }
          : scope === "workspace"
            ? { auth: "workspace", workspaceId: "other" as Workspace.Id }
            : AUTH;
    const client = new QueryClient();
    const { result, rerender } = renderHook(
      ({
        props,
        auth,
      }: {
        props: Props & { id: string };
        auth: StructuredQueryAuth;
      }) => {
        return useDataVizRuntimeColumnBindings({ props: props, auth: auth });
      },
      {
        initialProps: {
          props: first,
          auth: initialAuth as StructuredQueryAuth,
        },
        wrapper: _createWrapper(client),
      },
    );
    await waitFor(() => {
      return expect(result.current.status).toBe("ready");
    });
    rerender({ props: second, auth: changedAuth });
    await waitFor(() => {
      return expect(result.current.status).toBe("ready");
    });
    const saved = await DataPageColumnBindingPreparation.prepareChart({
      props: second,
      auth: changedAuth,
      queryClient: client,
      filters: [FILTER],
    });
    expect(saved).toMatchObject({
      globalFilterTargets: {
        filter: {
          columnId:
            second.columnBindingVersion === 1
              ? second.columnBindings.columns[0]!.id
              : undefined,
        },
      },
    });
    await withDuckDb(async (connection) => {
      await connection.run(
        "CREATE TABLE sales_a AS SELECT * FROM (VALUES ('North'), ('South')) t(region)",
      );
      const rows = await connection.runAndReadAll(
        applyDataPageFiltersToSql({
          sql: SQL,
          filters: result.current.runtime!.global.resolvedFilters,
        }),
      );
      expect(rows.getRowObjects()).toEqual([{ region: "North" }]);
    });
  },
);
