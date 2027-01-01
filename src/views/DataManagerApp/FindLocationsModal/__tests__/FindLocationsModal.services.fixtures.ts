/** Fake services for the Find locations tests, and agreements made in them. */
import { vi } from "vitest";
import { createExpectedGeocodeBinding } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import {
  makeCandidate,
  makeRunSummary,
  makeSavedSettings,
  TEST_AGREEMENT_ID,
  TEST_COLUMNS,
  TEST_JOB_ID,
  TEST_ROWS,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  makeSavedSettingsQuery,
  readSettingsFromServer,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type {
  CollectAddressChainsOptions,
  CollectAddressChainsResult,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type {
  AgreedRunSummary,
  FindLocationsServices,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

let lastSaveMicroseconds = 123_456;

/** A later time on every call, because every real save gets its own. */
function _makeNextSaveTime(): string {
  lastSaveMicroseconds += 1;
  return `2026-12-20T10:00:00.${lastSaveMicroseconds}+00:00`;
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
    levels: [
      { level: firstLevel, text: `${addressText}, ${options.countryName}` },
    ],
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
  | "readSavedSettings"
  | "getAllowance"
  | "collectAddressChains"
  | "searchAddress";

function _createFakeReadServices(): Pick<
  FindLocationsServices,
  FakeReadServiceName
> {
  return {
    getDatasetColumns: vi.fn(async () => {
      return TEST_COLUMNS;
    }),
    getSavedSettingsQuery: vi.fn(() => {
      return makeSavedSettingsQuery(null);
    }),
    readSavedSettings: vi.fn(readSettingsFromServer),
    getAllowance: vi.fn(async () => {
      return { monthlyAllowance: 500, usedThisMonth: 0, remaining: 500 };
    }),
    collectAddressChains: vi.fn(
      async (
        options: CollectAddressChainsOptions & { workspaceId: Workspace.Id },
      ) => {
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

function _createFakeWriteServices(): Omit<
  FindLocationsServices,
  FakeReadServiceName
> {
  return {
    saveSettings: vi.fn(
      async (draft: Parameters<FindLocationsServices["saveSettings"]>[0]) => {
        return makeSavedSettings({
          ...draft,
          addressColumnIds: [...draft.addressColumnIds],
          updatedAt: _makeNextSaveTime(),
        });
      },
    ),
    startRun: vi.fn(async () => {
      return TEST_JOB_ID;
    }),
    wake: vi.fn(async () => {
      return undefined;
    }),
    cancelRun: vi.fn(async () => {
      return undefined;
    }),
    isRunCancelled: vi.fn(async () => {
      return true;
    }),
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
