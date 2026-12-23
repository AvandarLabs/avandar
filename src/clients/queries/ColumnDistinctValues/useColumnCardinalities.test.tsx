import { Model } from "@avandar/models";
import {
  dehydrate,
  hydrate,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { useColumnCardinalities } from "@/clients/queries/ColumnDistinctValues/useColumnCardinalities";
import { getDefaultCategoricalColumn } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getDefaultCategoricalColumn/getDefaultCategoricalColumn";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

const runColumnCardinalityQueryMock = vi.hoisted(() => {
  return vi.fn();
});

vi.mock(
  "@/clients/queries/ColumnDistinctValues/runColumnCardinalityQuery/runColumnCardinalityQuery",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/clients/queries/ColumnDistinctValues/runColumnCardinalityQuery/runColumnCardinalityQuery")
      >();
    return {
      ...actual,
      runColumnCardinalityQuery: runColumnCardinalityQueryMock,
    };
  },
);

function _makeDataset(): Dataset.T {
  const now = new Date().toISOString();
  return Model.make("Dataset", {
    id: uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    createdAt: now,
    updatedAt: now,
    dateOfLastSync: undefined,
    description: undefined,
    isRestricted: false,
    name: "Facilities",
    sourceType: "csv_file",
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
  });
}

function _makeColumn(
  options: Readonly<{ dataset: Dataset.T; name: string }>,
): QueryColumn.T {
  const { dataset, name } = options;
  const now = new Date().toISOString();
  const baseColumn = Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: dataset.id,
    workspaceId: dataset.workspaceId,
    createdAt: now,
    updatedAt: now,
    name,
    originalName: name,
    originalDataType: "VARCHAR",
    dataType: "varchar",
    detectedDataType: "VARCHAR",
    description: undefined,
    columnIdx: 0,
  });
  return QueryColumn.makeFromDatasetColumn(baseColumn);
}

function _makeWrapper(queryClient: QueryClient) {
  return ({ children }: Readonly<{ children: ReactNode }>) => {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

describe("useColumnCardinalities", () => {
  it("survives dehydrate -> JSON.stringify -> JSON.parse -> hydrate and maps cleanly for getDefaultCategoricalColumn", async () => {
    runColumnCardinalityQueryMock.mockReset();
    runColumnCardinalityQueryMock.mockResolvedValue({
      country: 1,
      facility_type: 3,
      name: 50,
    });
    const dataset = _makeDataset();
    const country = _makeColumn({ dataset, name: "country" });
    const facilityType = _makeColumn({ dataset, name: "facility_type" });
    const name = _makeColumn({ dataset, name: "name" });

    const sourceClient = new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, retry: false } },
    });
    const { result: first } = renderHook(
      () => {
        return useColumnCardinalities({
          dataSource: dataset,
          columns: [country, facilityType, name],
        });
      },
      { wrapper: _makeWrapper(sourceClient) },
    );

    await waitFor(() => {
      expect(first.current.isSuccess).toBe(true);
    });

    const roundTripped = JSON.parse(JSON.stringify(dehydrate(sourceClient)));
    const hydratedClient = new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, retry: false } },
    });
    hydrate(hydratedClient, roundTripped);

    // Second layer over the same dataset with brand-new QueryColumn.Ids.
    const layer2Country = _makeColumn({ dataset, name: "country" });
    const layer2FacilityType = _makeColumn({ dataset, name: "facility_type" });
    const layer2Name = _makeColumn({ dataset, name: "name" });

    const { result: second } = renderHook(
      () => {
        return useColumnCardinalities({
          dataSource: dataset,
          columns: [layer2Country, layer2FacilityType, layer2Name],
        });
      },
      { wrapper: _makeWrapper(hydratedClient) },
    );

    expect(runColumnCardinalityQueryMock).toHaveBeenCalledTimes(1);
    expect(second.current.data).toBeInstanceOf(Map);
    expect(second.current.data?.get(layer2Country.id)).toBe(1);
    expect(second.current.data?.get(layer2FacilityType.id)).toBe(3);

    const picked = getDefaultCategoricalColumn({
      columns: {
        textColumns: [layer2Country, layer2FacilityType, layer2Name],
        otherColumns: [],
      },
      countsByColumnId: second.current.data,
    });
    expect(picked?.id).toBe(layer2FacilityType.id);
  });

  it("maps a column named like an Object prototype member to its own count and omits an uncounted one", async () => {
    runColumnCardinalityQueryMock.mockReset();
    runColumnCardinalityQueryMock.mockResolvedValue(
      Object.fromEntries([
        ["__proto__", 2],
        ["name", 50],
      ]),
    );
    const dataset = _makeDataset();
    const sourceClient = new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, retry: false } },
    });
    const { result: first } = renderHook(
      () => {
        return useColumnCardinalities({
          dataSource: dataset,
          columns: [
            _makeColumn({ dataset, name: "__proto__" }),
            _makeColumn({ dataset, name: "name" }),
            _makeColumn({ dataset, name: "constructor" }),
          ],
        });
      },
      { wrapper: _makeWrapper(sourceClient) },
    );

    await waitFor(() => {
      expect(first.current.isSuccess).toBe(true);
    });

    const roundTripped = JSON.parse(JSON.stringify(dehydrate(sourceClient)));
    const hydratedClient = new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, retry: false } },
    });
    hydrate(hydratedClient, roundTripped);

    const protoColumn = _makeColumn({ dataset, name: "__proto__" });
    const nameColumn = _makeColumn({ dataset, name: "name" });
    const constructorColumn = _makeColumn({ dataset, name: "constructor" });
    const { result: second } = renderHook(
      () => {
        return useColumnCardinalities({
          dataSource: dataset,
          columns: [protoColumn, nameColumn, constructorColumn],
        });
      },
      { wrapper: _makeWrapper(hydratedClient) },
    );

    expect(runColumnCardinalityQueryMock).toHaveBeenCalledTimes(1);
    expect(second.current.data?.get(protoColumn.id)).toBe(2);
    expect(second.current.data?.get(nameColumn.id)).toBe(50);
    expect(second.current.data?.has(constructorColumn.id)).toBe(false);

    const picked = getDefaultCategoricalColumn({
      columns: {
        textColumns: [protoColumn, nameColumn, constructorColumn],
        otherColumns: [],
      },
      countsByColumnId: second.current.data,
    });
    expect(picked?.id).toBe(protoColumn.id);
  });

  it("produces the exact same cache key when columns are reordered and does not refetch", async () => {
    runColumnCardinalityQueryMock.mockReset();
    runColumnCardinalityQueryMock.mockResolvedValue({
      country: 1,
      facility_type: 3,
    });
    const dataset = _makeDataset();
    const country = _makeColumn({ dataset, name: "country" });
    const facilityType = _makeColumn({ dataset, name: "facility_type" });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, retry: false } },
    });

    const { result, rerender } = renderHook(
      ({ cols }: Readonly<{ cols: readonly QueryColumn.T[] }>) => {
        return useColumnCardinalities({
          dataSource: dataset,
          columns: cols,
        });
      },
      {
        initialProps: {
          cols: [country, facilityType] as readonly QueryColumn.T[],
        },
        wrapper: _makeWrapper(queryClient),
      },
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    rerender({ cols: [facilityType, country] });

    expect(runColumnCardinalityQueryMock).toHaveBeenCalledTimes(1);
    expect(result.current.data?.get(facilityType.id)).toBe(3);
    expect(result.current.data?.get(country.id)).toBe(1);
  });

  it("keeps a __proto__ count across a refetch that changes another count", async () => {
    runColumnCardinalityQueryMock.mockReset();
    runColumnCardinalityQueryMock
      .mockResolvedValueOnce(
        Object.fromEntries([
          ["__proto__", 2],
          ["name", 50],
        ]),
      )
      .mockResolvedValueOnce(
        Object.fromEntries([
          ["__proto__", 2],
          ["name", 51],
        ]),
      );
    const dataset = _makeDataset();
    const sourceClient = new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, retry: false } },
    });
    const { result: first } = renderHook(
      () => {
        return useColumnCardinalities({
          dataSource: dataset,
          columns: [
            _makeColumn({ dataset, name: "__proto__" }),
            _makeColumn({ dataset, name: "name" }),
          ],
        });
      },
      { wrapper: _makeWrapper(sourceClient) },
    );

    await waitFor(() => {
      expect(first.current.isSuccess).toBe(true);
    });

    const roundTripped = JSON.parse(JSON.stringify(dehydrate(sourceClient)));
    const hydratedClient = new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, retry: false } },
    });
    hydrate(hydratedClient, roundTripped);

    const protoColumn = _makeColumn({ dataset, name: "__proto__" });
    const nameColumn = _makeColumn({ dataset, name: "name" });
    const { result: second } = renderHook(
      () => {
        return useColumnCardinalities({
          dataSource: dataset,
          columns: [protoColumn, nameColumn],
        });
      },
      { wrapper: _makeWrapper(hydratedClient) },
    );

    await hydratedClient.refetchQueries();

    await waitFor(() => {
      expect(second.current.data?.get(nameColumn.id)).toBe(51);
    });
    expect(runColumnCardinalityQueryMock).toHaveBeenCalledTimes(2);
    expect(second.current.data?.get(protoColumn.id)).toBe(2);
  });
});
