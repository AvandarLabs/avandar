import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { createExpectedGeocodeBinding } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { cleanup, render } from "@/test-utils";
import { listAddressColumnChoices } from "@/views/DataManagerApp/FindLocationsModal/addressColumnChoices/addressColumnChoices";
import { FindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import type { CatalogQuery } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import type { CollectAddressChainsOptions, CollectAddressChainsResult } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { AddressSettingsDraft, AgreedRunSummary, FindLocationsServices, RunSummary, SavedAddressSettings } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { FindLocationsContextValue } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type { GeocodeCandidate } from "@sbfn/geocode/GeocoderProvider.types";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

const CREATED_AT = "2026-12-20T10:00:00.000Z";

/** Microsecond precision, which a round trip through `Date` would drop. */
const BINDING_SAVED_AT = "2026-12-20T10:00:00.123456+00:00";

let lastSaveMicroseconds = 123_456;

/** A later time on every call, because every real save gets its own. */
function _makeNextSaveTime(): string {
  lastSaveMicroseconds += 1;
  return `2026-12-20T10:00:00.${lastSaveMicroseconds}+00:00`;
}

/** The dataset, workspace, person, and run every flow test uses. */
export const TEST_DATASET_ID = uuid<Dataset.Id>();
export const TEST_WORKSPACE_ID = uuid<Workspace.Id>();
export const TEST_USER_ID: string = uuid();
export const TEST_JOB_ID = uuid<BackgroundJob.Id>();
export const TEST_BINDING_ID = uuid<DatasetGeocodingBinding.Id>();
export const TEST_AGREEMENT_ID: string = uuid();

/** Builds one text column of the test dataset. */
export function makeAddressColumn(options: {
  name: string;
  columnIdx: number;
  isDictionaryCopy?: boolean;
}): DatasetColumn.T {
  return Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: TEST_DATASET_ID,
    workspaceId: TEST_WORKSPACE_ID,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    name: options.name,
    originalName: options.name,
    originalDataType: "VARCHAR",
    dataType: "varchar",
    detectedDataType: "VARCHAR",
    description: undefined,
    columnIdx: options.columnIdx,
    dictionaryBindingId: options.isDictionaryCopy
      ? uuid<DictionaryBinding.Id>()
      : undefined,
  });
}

export const SITE_COLUMN = makeAddressColumn({ name: "site", columnIdx: 0 });
export const STREET_COLUMN = makeAddressColumn({ name: "street", columnIdx: 1 });
export const DISTRICT_COLUMN = makeAddressColumn({
  name: "district",
  columnIdx: 2,
});
export const CITY_COLUMN = makeAddressColumn({ name: "city", columnIdx: 3 });

/** The test dataset's columns in stored order. */
export const TEST_COLUMNS: readonly DatasetColumn.T[] = [
  SITE_COLUMN,
  STREET_COLUMN,
  DISTRICT_COLUMN,
  CITY_COLUMN,
];

/** The three columns saved settings add and fill, after the stored ones. */
export const LATITUDE_COLUMN = makeAddressColumn({
  name: "latitude",
  columnIdx: 4,
});
export const LONGITUDE_COLUMN = makeAddressColumn({
  name: "longitude",
  columnIdx: 5,
});
export const LOCATION_MATCH_COLUMN = makeAddressColumn({
  name: "location_match",
  columnIdx: 6,
});

/** Made-up rows of the test dataset, keyed by stored column name. */
export const TEST_ROWS: ReadonlyArray<Readonly<Record<string, string>>> = [
  { site: "North post", street: "Calle Falsa 123", district: "Miraflores", city: "Lima" },
  { site: "South post", street: "Avenida Inventada 456", district: "Barranco", city: "Lima" },
  { site: "East post", street: "Calle Falsa 123", district: "Miraflores", city: "Lima" },
  { site: "West post", street: "", district: "San Isidro", city: "Lima" },
];

/** Saved settings that read street, district, and city in Peru. */
export function makeSavedSettings(
  overrides: Partial<SavedAddressSettings> = {},
): SavedAddressSettings {
  return Model.make("DatasetGeocodingBinding", {
    id: TEST_BINDING_ID,
    datasetId: TEST_DATASET_ID,
    workspaceId: TEST_WORKSPACE_ID,
    consentedBy: TEST_USER_ID as User.Id,
    createdAt: BINDING_SAVED_AT,
    consentedAt: BINDING_SAVED_AT,
    updatedAt: BINDING_SAVED_AT,
    addressColumnIds: [STREET_COLUMN.id, DISTRICT_COLUMN.id, CITY_COLUMN.id],
    latitudeColumnId: LATITUDE_COLUMN.id,
    longitudeColumnId: LONGITUDE_COLUMN.id,
    matchColumnId: LOCATION_MATCH_COLUMN.id,
    countryCode: "pe",
    language: "en",
    ...overrides,
  });
}

/**
 * The query client saved-settings queries are bound to. A test that reads
 * them with `useQuery` must render with this client, because the query only
 * exposes data its own client verified.
 */
export const TEST_QUERY_CLIENT = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

/** Signs the test person in and lets them read the test dataset. */
function _authorizeTestLocationReads(): void {
  LocationReadScope.setDependenciesForTest({
    queryClient: TEST_QUERY_CLIENT,
    duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
    waitForPlatform: async () => {
      return "web";
    },
    isDesktop: () => {
      return false;
    },
  });
  if (LocationReadScope.getAuthenticatedUserId() !== TEST_USER_ID) {
    LocationReadScope.onAuthChange("SIGNED_IN", TEST_USER_ID as User.Id);
  }
}

/**
 * The app's real saved-settings query, with only the reads behind it faked,
 * so authorization and `select` behave as they do in the app.
 */
export function makeSavedSettingsQuery(
  saved: SavedAddressSettings | null,
): CatalogQuery<DatasetGeocodingBinding.T | null> {
  _authorizeTestLocationReads();
  CatalogReads.setDependenciesForTest({
    queryClient: TEST_QUERY_CLIENT,
    waitForPlatform: async () => {
      return "web";
    },
    isOnline: () => {
      return true;
    },
    getDatasetById: async ({ id }) => {
      return { id, workspaceId: TEST_WORKSPACE_ID } as Dataset.T;
    },
    getGeocodingBindingByDatasetId: async () => {
      return saved ?? undefined;
    },
    assertMembershipFn: async () => {
      return TEST_USER_ID as User.Id;
    },
    assertRelationsFn: async ({ referencedDatasetIds }) => {
      return [...referencedDatasetIds] as Dataset.Id[];
    },
  });
  return CatalogReads.getGeocodingBindingQuery(TEST_DATASET_ID);
}

/**
 * Closes what a test rendered, signs the test person out, and forgets
 * everything read for them. Call it in `afterEach` of any test that reads
 * saved settings, with `makeSavedSettingsQuery` or through the flow's pages.
 */
export function resetFindLocationsTestState(): void {
  // A page still showing would read again as soon as its data is dropped.
  cleanup();
  CatalogReads.resetForTest();
  LocationReadScope.resetForTest();
  TEST_QUERY_CLIENT.clear();
}

/** A one-level chain: the address plus the country's English name. */
export function makeChain(options: {
  addressText: string;
  firstLevel?: number;
}): GeocodeChain {
  return {
    addressKey: options.addressText.toLowerCase(),
    addressText: options.addressText,
    levels: [
      { level: options.firstLevel ?? 0, text: `${options.addressText}, Peru` },
    ],
  };
}

export const CALLE_FALSA_CHAIN = makeChain({
  addressText: "Calle Falsa 123, Miraflores, Lima",
});
export const AVENIDA_CHAIN = makeChain({
  addressText: "Avenida Inventada 456, Barranco, Lima",
});
export const SAN_ISIDRO_CHAIN = makeChain({
  addressText: "San Isidro, Lima",
  firstLevel: 1,
});

/** The test dataset's three distinct addresses, in row order. */
export const TEST_CHAINS: readonly GeocodeChain[] = [
  CALLE_FALSA_CHAIN,
  AVENIDA_CHAIN,
  SAN_ISIDRO_CHAIN,
];

/** How many test rows share each address. */
export const TEST_ROW_COUNT_BY_ADDRESS_KEY: Readonly<Record<string, number>> = {
  [CALLE_FALSA_CHAIN.addressKey]: 2,
  [AVENIDA_CHAIN.addressKey]: 1,
  [SAN_ISIDRO_CHAIN.addressKey]: 1,
};

/** The draft for street, district, and city in Peru, matched in English. */
export const TEST_DRAFT: AddressSettingsDraft = {
  addressColumnIds: [STREET_COLUMN.id, DISTRICT_COLUMN.id, CITY_COLUMN.id],
  countryCode: "pe",
  language: "en",
};

/** The summary of a dataset with nothing located yet. */
export function makeRunSummary(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    countryCode: "pe",
    language: "en",
    chains: TEST_CHAINS,
    chainsRefusal: undefined,
    rowCountByAddressKey: TEST_ROW_COUNT_BY_ADDRESS_KEY,
    rowCount: 4,
    distinctAddressCount: 3,
    alreadyFoundCount: 0,
    addressesToFindCount: 3,
    lookupsNeededCount: 3,
    remainingLookups: 500,
    isChangingAddress: false,
    ...overrides,
  };
}

/**
 * A summary as it stands once the person agreed and the save succeeded. Each
 * call is a new agreement with its own save time. Pass the window's own
 * `services`, or the agreement counts as one of another session.
 */
export function makeAgreedRunSummary(
  overrides: Partial<AgreedRunSummary> = {},
): AgreedRunSummary {
  return {
    ...makeRunSummary(),
    agreementId: TEST_AGREEMENT_ID,
    expectedBinding: createExpectedGeocodeBinding(
      makeSavedSettings({ updatedAt: _makeNextSaveTime() }),
    ),
    services: createFakeServices(),
    ...overrides,
  };
}

/** A confident building match for `text`, inside Lima. */
export function makeCandidate(options: {
  text: string;
  confidence?: number;
  resultType?: string;
}): GeocodeCandidate {
  return {
    label: `${options.text} (matched)`,
    latitude: -12.12,
    longitude: -77.03,
    confidence: options.confidence ?? 0.9,
    resultType: options.resultType ?? "building",
  };
}

function _chainOfRow(options: {
  row: Readonly<Record<string, string>>;
  columnNames: readonly string[];
  countryName: string;
}): GeocodeChain {
  const parts = options.columnNames.map((columnName) => {
    return options.row[columnName] ?? "";
  });
  const addressText = parts
    .filter((part) => {
      return part !== "";
    })
    .join(", ");
  // Like a run's chain, blank leading columns collapse into a later level.
  const firstLevel = Math.max(
    0,
    parts.findIndex((part) => {
      return part !== "";
    }),
  );
  return {
    addressKey: addressText.toLowerCase(),
    addressText,
    levels: [{ level: firstLevel, text: `${addressText}, ${options.countryName}` }],
  };
}

/**
 * A stand-in for the in-browser collecting read over `TEST_ROWS`. It joins
 * the chosen columns in the given order, so tests can see the order matter.
 * Each chain has one level: the address plus the country name.
 */
export function collectFromTestRows(
  options: CollectAddressChainsOptions,
): CollectAddressChainsResult {
  const rowChains = TEST_ROWS.map((row) => {
    return _chainOfRow({
      row,
      columnNames: options.addressColumnOriginalNames,
      countryName: options.countryName,
    });
  });
  const chainsByKey = new Map(
    rowChains.map((chain) => {
      return [chain.addressKey, chain] as const;
    }),
  );
  const chains = [...chainsByKey.values()];
  const rowCountByAddressKey = Object.fromEntries(
    chains.map((chain) => {
      const rowCount = rowChains.filter((rowChain) => {
        return rowChain.addressKey === chain.addressKey;
      }).length;
      return [chain.addressKey, rowCount];
    }),
  );
  return {
    chains: chains.slice(0, options.limit ?? chains.length),
    rowCountByAddressKey,
    rowCount: TEST_ROWS.length,
    distinctAddressCount: chains.length,
    missingAddressCount: chains.length,
  };
}

type FakeReadServiceName =
  | "getDatasetColumns"
  | "getSavedSettingsQuery"
  | "getAllowance"
  | "collectAddressChains"
  | "searchAddress";

function _createFakeReadServices(): Pick<FindLocationsServices, FakeReadServiceName> {
  return {
    getDatasetColumns: vi.fn(async () => {
      return TEST_COLUMNS;
    }),
    getSavedSettingsQuery: vi.fn(() => {
      return makeSavedSettingsQuery(null);
    }),
    getAllowance: vi.fn(async () => {
      return { monthlyAllowance: 500, usedThisMonth: 0, remaining: 500 };
    }),
    collectAddressChains: vi.fn(
      async (options: CollectAddressChainsOptions & { workspaceId: Workspace.Id }) => {
        return collectFromTestRows(options);
      },
    ),
    // A text with a street number matches a building, anything else an area.
    searchAddress: vi.fn(async (options: { text: string }) => {
      return [
        makeCandidate({
          text: options.text,
          resultType: /\d/.test(options.text) ? "building" : "suburb",
        }),
      ];
    }),
  };
}

function _createFakeWriteServices(): Omit<FindLocationsServices, FakeReadServiceName> {
  return {
    saveSettings: vi.fn(async (draft: Parameters<FindLocationsServices["saveSettings"]>[0]) => {
      return makeSavedSettings({
        ...draft,
        addressColumnIds: [...draft.addressColumnIds],
        updatedAt: _makeNextSaveTime(),
      });
    }),
    startRun: vi.fn(async () => {
      return TEST_JOB_ID;
    }),
    wake: vi.fn(async () => {
      return undefined;
    }),
    cancelRun: vi.fn(async () => {
      return undefined;
    }),
    isRunCancelled: vi.fn(async () => true),
    isOwnerCurrent: vi.fn(() => {
      return true;
    }),
    recordConsent: vi.fn(async () => {
      return undefined;
    }),
    refreshLocatedDataset: vi.fn(async () => {
      return undefined;
    }),
    refreshRunningJobs: vi.fn(async () => {
      return undefined;
    }),
  };
}

/** Fake services that succeed. Pass overrides to change one call. */
export function createFakeServices(
  overrides: Partial<FindLocationsServices> = {},
): FindLocationsServices {
  return {
    ..._createFakeReadServices(),
    ..._createFakeWriteServices(),
    ...overrides,
  };
}

/**
 * What a page reads when nothing is saved yet. Overrides replace single
 * fields, and the choices follow the overridden columns and settings.
 */
export function createTestContextValue(
  overrides: Partial<FindLocationsContextValue> = {},
): FindLocationsContextValue {
  return {
    datasetId: TEST_DATASET_ID,
    workspaceId: TEST_WORKSPACE_ID,
    userId: TEST_USER_ID,
    services: createFakeServices(),
    columns: TEST_COLUMNS,
    choices: listAddressColumnChoices({
      columns: overrides.columns ?? TEST_COLUMNS,
      saved: overrides.saved ?? null,
    }),
    saved: null,
    onRunStarted: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
}

/**
 * Renders a page of the flow on its own. It uses `TEST_QUERY_CLIENT`, so call
 * `resetFindLocationsTestState` in `afterEach`. `changeContext` shows the same
 * page again after the dataset, its settings or its columns changed.
 */
export function renderInFindLocationsContext(
  ui: ReactElement,
  contextValue: FindLocationsContextValue,
): RenderResult & {
  changeContext: (contextValue: FindLocationsContextValue) => void;
} {
  let currentValue = contextValue;
  const result = render(ui, {
    wrapper: ({ children }: { children: ReactNode }) => {
      return (
        <QueryClientProvider client={TEST_QUERY_CLIENT}>
          <FindLocationsContext.Provider value={currentValue}>
            {children}
          </FindLocationsContext.Provider>
        </QueryClientProvider>
      );
    },
  });
  return {
    ...result,
    changeContext: (nextValue) => {
      currentValue = nextValue;
      result.rerender(ui);
    },
  };
}
