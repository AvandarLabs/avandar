/**
 * Integration tests for what every location reader does when the server
 * refuses a read: the query loader, the saved query source check, the mounted
 * settings and found location queries, address collection, and the column
 * catalog.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LOCATED_DATASET_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  readColumnsOfBothDatasets,
  READERS,
  REFUSED_READS,
  harness,
  getColumnsMock,
  setUpDeniedReads,
  tearDownDeniedReads,
  readSettingsQuery,
  collectAddresses,
  getRequestMock,
  makeHttpError,
  settle,
  flushMacrotask,
  countKeptLocations,
  keepAgedLocations,
  datasetGetByIdMock,
} from "@/clients/qetl/QueryMediator/__tests__/deniedLocationReads.fixtures";
import {
  captureCatalogTestTicket,
  createDeferred,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  OTHER_DATASET_ID,
  OTHER_USER_ID,
} from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";

// Registers the fixture's module mocks before any import above loads a client.
await vi.hoisted(async () => {
  await import("./deniedLocationReads.fixtures");
});

beforeEach(setUpDeniedReads);

afterEach(tearDownDeniedReads);

describe("location readers refused by the server", () => {
  it.each(REFUSED_READS)(
    "ends access when the server answers $status to the $refused request of $label",
    async ({ read, refused, status }) => {
      const ticket = captureCatalogTestTicket();
      const siblingTicket = captureCatalogTestTicket(OTHER_DATASET_ID);
      getRequestMock(refused).mockRejectedValue(makeHttpError(status));

      await settle(read());

      expect({
        dataset: LocationReadScope.isCurrent(ticket),
        sibling: LocationReadScope.isCurrent(siblingTicket),
      }).toEqual({ dataset: false, sibling: status === 403 });
    },
  );

  it.each(REFUSED_READS)(
    "keeps no locations of the dataset after $status to the $refused request of $label",
    async ({ read, refused, status }) => {
      await keepAgedLocations();
      getRequestMock(refused).mockRejectedValue(makeHttpError(status));

      await settle(read());

      expect({
        dataset: countKeptLocations(LOCATED_DATASET_ID),
        sibling: countKeptLocations(OTHER_DATASET_ID),
      }).toEqual({ dataset: 0, sibling: status === 403 ? 2 : 0 });
    },
  );

  it.each(REFUSED_READS)(
    "leaves a newer session alone when $status to the $refused request of $label arrives late",
    async ({ read, refused, status }) => {
      const answer = createDeferred<never>();
      const requestMock = getRequestMock(refused);
      requestMock.mockReturnValue(answer.promise);
      const outcome = settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID, {
        sessionId: "session-2",
      });
      const newerTicket = LocationReadScope.capture({
        userId: OTHER_USER_ID,
        workspaceId: LOCATED_WORKSPACE_ID,
        datasetId: LOCATED_DATASET_ID,
      });
      answer.reject(makeHttpError(status));
      await outcome;
      await flushMacrotask();

      expect(LocationReadScope.isCurrent(newerTicket)).toBe(true);
    },
  );

  it.each(READERS)(
    "leaves access granted again alone when 403 to the $refused request of $label arrives late",
    async ({ read, refused }) => {
      const answer = createDeferred<never>();
      const requestMock = getRequestMock(refused);
      requestMock.mockReturnValue(answer.promise);
      const outcome = settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      LocationReadScope.revoke(LOCATED_DATASET_ID);
      const newerTicket = captureCatalogTestTicket();
      answer.reject(makeHttpError(403));
      await outcome;
      await flushMacrotask();

      expect(LocationReadScope.isCurrent(newerTicket)).toBe(true);
    },
  );

  it.each(READERS)(
    "ends the session once when 401 to the $refused request of $label arrives after only its dataset's access changed",
    async ({ read, refused }) => {
      const answer = createDeferred<never>();
      const requestMock = getRequestMock(refused);
      requestMock.mockReturnValue(answer.promise);
      const generation = LocationReadScope.getSessionGeneration();
      const outcome = settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      LocationReadScope.revoke(LOCATED_DATASET_ID);
      answer.reject(makeHttpError(401));
      await outcome;
      await flushMacrotask();

      expect(LocationReadScope.getSessionGeneration() - generation).toBe(1);
    },
  );

  it.each(READERS)(
    "delivers nothing from the pending $refused request of $label once another read is refused",
    async ({ read, refused }) => {
      const answer = createDeferred<unknown>();
      const requestMock = getRequestMock(refused);
      const value = await requestMock({
        datasetId: LOCATED_DATASET_ID,
        id: LOCATED_DATASET_ID,
        referencedDatasetIds: [LOCATED_DATASET_ID],
      });
      requestMock.mockClear();
      requestMock.mockReturnValueOnce(answer.promise);
      const outcome = settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      const other =
        refused === "columns"
          ? { mock: harness.getBindingMock, read: readSettingsQuery }
          : { mock: getColumnsMock, read: readColumnsOfBothDatasets };
      const ticket = captureCatalogTestTicket();
      other.mock.mockRejectedValue(makeHttpError(403));
      await settle(other.read());
      expect(LocationReadScope.isCurrent(ticket)).toBe(false);
      answer.resolve(value);

      const delivered = await outcome;
      expect(delivered instanceof Error ? undefined : delivered).toBe(
        undefined,
      );
      expect(countKeptLocations(LOCATED_DATASET_ID)).toBe(0);
    },
  );

  it.each(READERS)(
    "keeps access when the $refused request of $label fails without a refusal",
    async ({ read, refused }) => {
      const ticket = captureCatalogTestTicket();
      getRequestMock(refused).mockRejectedValue(makeHttpError(500));

      await settle(read());

      expect(LocationReadScope.isCurrent(ticket)).toBe(true);
    },
  );

  it.each([
    ["PGRST301", false],
    ["42501", true],
  ] as const)(
    "ends access when the dataset request fails with only the code %s",
    async (code, isSiblingCurrent) => {
      const ticket = captureCatalogTestTicket();
      const siblingTicket = captureCatalogTestTicket(OTHER_DATASET_ID);
      datasetGetByIdMock.mockRejectedValue(
        Object.assign(new Error("refused"), { code }),
      );

      await settle(collectAddresses());

      expect(LocationReadScope.isCurrent(ticket)).toBe(false);
      expect(LocationReadScope.isCurrent(siblingTicket)).toBe(isSiblingCurrent);
    },
  );
});
