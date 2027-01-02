import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QetlRunQuery } from "@/clients/qetl/QueryMediator/QueryMediator.types";

/** Identifies the relation fixture dataset. */
export const DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" as Dataset.Id;

/** Identifies the account and workspace that own the test cache. */
export const PRINCIPAL_KEY = "w:11111111-1111-4111-8111-111111111111:user";

/** Builds the shared run-query test double. */
export function createRunQueryStub(): QetlRunQuery {
  return createPartialDoubleForTest<QetlRunQuery>(vi.fn());
}

/** Supplies mock relation access and Parquet loading. */
const { getWrapperForRefMock, loadParquetMock } = vi.hoisted(() => {
  return { getWrapperForRefMock: vi.fn(), loadParquetMock: vi.fn() };
});

export { getWrapperForRefMock, loadParquetMock };

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { loadParquet: loadParquetMock } };
});

vi.mock("@/clients/DuckDbClient/duckDbFileRegistry", () => {
  return { registerParquetFile: vi.fn(async () => {}) };
});

vi.mock("@/clients/qetl/RelationRegistry/RelationRegistry", () => {
  return { getWrapperForRef: getWrapperForRefMock };
});

vi.mock(
  "@/clients/qetl/QueryMediator/relationLoading/createRegistryForFetch",
  () => {
    return { createRegistryForFetch: vi.fn() };
  },
);
