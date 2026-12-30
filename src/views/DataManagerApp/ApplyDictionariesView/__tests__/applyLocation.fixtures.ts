/**
 * Shared test fixtures and scope setup for located dataset tests in
 * `ApplyDictionariesView`.
 */

import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { vi } from "vitest";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

/** Shared workspace UUID for located apply-dictionary tests. */
export const APPLY_WORKSPACE_ID =
  "11111111-1111-4111-8111-111111111111" as Workspace.Id;
/** Primary authenticated user UUID for located apply-dictionary tests. */
export const APPLY_USER_A = "00000000-0000-4000-8000-000000000001" as User.Id;
/** Second user UUID used for owner-switch access tests. */
export const APPLY_USER_B = "00000000-0000-4000-8000-000000000002" as User.Id;
/** Located dataset UUID for apply-dictionary tests. */
export const APPLY_DATASET_ID =
  "22222222-2222-4222-8222-222222222222" as Dataset.Id;

const LOC_ID =
  "33333333-3333-4333-8333-333333333333" as DatasetGeocodingBinding.Id;
const DICT_ID = "44444444-4444-4444-8444-444444444444" as DictionaryBinding.Id;

/** Column IDs for the located apply-dictionary fixture set. */
export const APPLY_COLUMN_IDS = {
  /** Street address column ID for the located apply fixture. */
  street: "55555555-5555-4555-8555-555555555501" as DatasetColumn.Id,
  /** Physical latitude column ID kept beside bound outputs. */
  realLat: "55555555-5555-4555-8555-555555555502" as DatasetColumn.Id,
  /** Unbound copied latitude column ID used as a kept physical copy. */
  keptCopy: "55555555-5555-4555-8555-555555555503" as DatasetColumn.Id,
  /** Bound latitude output column ID. */
  boundLat: "55555555-5555-4555-8555-555555555504" as DatasetColumn.Id,
  /** Bound longitude output column ID. */
  boundLng: "55555555-5555-4555-8555-555555555505" as DatasetColumn.Id,
  /** Bound location-match output column ID. */
  boundMatch: "55555555-5555-4555-8555-555555555506" as DatasetColumn.Id,
} as const;

/** Access-loss transitions exercised across apply-dictionary tests. */
export type AccessLossTransition =
  | "sign-out"
  | "membership-revocation"
  | "owner-switch";

type ColumnSeed = Readonly<{
  id: DatasetColumn.Id;
  name: string;
  originalName?: string;
  columnIdx: number;
  dictionaryBindingId?: DictionaryBinding.Id;
}>;

function _makeColumn(seed: ColumnSeed): DatasetColumn.T {
  return Model.make("DatasetColumn", {
    id: seed.id,
    datasetId: APPLY_DATASET_ID,
    workspaceId: APPLY_WORKSPACE_ID,
    name: seed.name,
    originalName: seed.originalName ?? seed.name,
    originalDataType: "VARCHAR",
    detectedDataType: "VARCHAR",
    dataType: "varchar",
    description: undefined,
    columnIdx: seed.columnIdx,
    dictionaryBindingId: seed.dictionaryBindingId,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  });
}

/** Builds a valid dataset fixture for located apply-dictionary tests. */
export function makeApplyDataset(): Dataset.T {
  return Model.make("Dataset", {
    id: APPLY_DATASET_ID,
    name: "Field sites",
    sourceType: "csv_file",
    workspaceId: APPLY_WORKSPACE_ID,
    ownerId: APPLY_USER_A,
    ownerProfileId:
      "99999999-9999-4999-8999-999999999999" as Dataset.T["ownerProfileId"],
    isRestricted: false,
    description: undefined,
    dateOfLastSync: undefined,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  });
}

/** Builds a location settings fixture matching `APPLY_COLUMN_IDS`. */
export function makeApplyLocationBinding(): DatasetGeocodingBinding.T {
  return Model.make("DatasetGeocodingBinding", {
    id: LOC_ID,
    datasetId: APPLY_DATASET_ID,
    workspaceId: APPLY_WORKSPACE_ID,
    addressColumnIds: [APPLY_COLUMN_IDS.street],
    latitudeColumnId: APPLY_COLUMN_IDS.boundLat,
    longitudeColumnId: APPLY_COLUMN_IDS.boundLng,
    matchColumnId: APPLY_COLUMN_IDS.boundMatch,
    countryCode: "us",
    language: "en",
    consentedAt: "2026-12-20T00:00:00.000Z",
    consentedBy: APPLY_USER_A,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  });
}

/** Unsorted columns mixing physical, kept-copy, and bound output columns. */
export const APPLY_LOCATED_COLUMNS: readonly DatasetColumn.T[] = [
  _makeColumn({
    id: APPLY_COLUMN_IDS.boundMatch,
    name: "location_match",
    columnIdx: 5,
  }),
  _makeColumn({
    id: APPLY_COLUMN_IDS.realLat,
    name: "latitude",
    columnIdx: 3,
  }),
  _makeColumn({
    id: APPLY_COLUMN_IDS.boundLat,
    name: "location_latitude_2",
    columnIdx: 2,
  }),
  _makeColumn({
    id: APPLY_COLUMN_IDS.keptCopy,
    name: "street_original",
    originalName: "street",
    columnIdx: 4,
    dictionaryBindingId: DICT_ID,
  }),
  _makeColumn({ id: APPLY_COLUMN_IDS.street, name: "street", columnIdx: 1 }),
  _makeColumn({
    id: APPLY_COLUMN_IDS.boundLng,
    name: "renamed_lng",
    originalName: "location_longitude_2",
    columnIdx: 0,
  }),
];

/** Applies a sign-out, membership revocation, or owner switch to scope. */
export function triggerApplyAccessLoss(kind: AccessLossTransition): void {
  if (kind === "sign-out") {
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    return;
  }
  if (kind === "membership-revocation") {
    LocationReadScope.revokeWorkspace(APPLY_WORKSPACE_ID);
    return;
  }
  LocationReadScope.onAuthChange("SIGNED_IN", APPLY_USER_B);
}

function _configureLocationDeps(
  options: Readonly<{
    queryClient: QueryClient;
    getDataset: () => Dataset.T | undefined;
    getBindingMock: ReturnType<typeof vi.fn>;
  }>,
): void {
  const { queryClient, getDataset, getBindingMock } = options;
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  LocationReadScope.setDependenciesForTest({
    queryClient,
    duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
    waitForPlatform: async () => {
      return "web";
    },
    isDesktop: () => {
      return false;
    },
  });
  CatalogReads.setDependenciesForTest({
    queryClient,
    waitForPlatform: async () => {
      return "web";
    },
    isOnline: () => {
      return true;
    },
    getDatasetById: async () => {
      return getDataset();
    },
    getGeocodingBindingByDatasetId: getBindingMock,
    assertMembershipFn: async () => {
      return LocationReadScope.getAuthenticatedUserId() ?? APPLY_USER_A;
    },
    assertRelationsFn: async ({ referencedDatasetIds }) => {
      return [...referencedDatasetIds] as Dataset.Id[];
    },
  });
  LocationReadScope.onAuthChange("SIGNED_IN", APPLY_USER_A);
}

/** Wires a fresh `QueryClient`, `LocationReadScope`, and `CatalogReads`. */
export function setupApplyCatalogHarness(
  getDataset: () => Dataset.T | undefined,
): Readonly<{
  queryClient: QueryClient;
  getBindingMock: ReturnType<typeof vi.fn>;
  wrapper: (props: Readonly<{ children: ReactNode }>) => ReactNode;
}> {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const getBindingMock = vi.fn(async () => {
    return makeApplyLocationBinding();
  });
  _configureLocationDeps({ queryClient, getDataset, getBindingMock });
  return {
    queryClient,
    getBindingMock,
    wrapper: ({ children }) => {
      return createElement(
        QueryClientProvider,
        { client: queryClient },
        children,
      );
    },
  };
}
