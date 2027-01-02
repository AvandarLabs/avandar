/**
 * Integration tests for what every location reader does when it is answered
 * 401 after the session's token refreshed.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOCATED_DATASET_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  READERS,
  setUpDeniedReads,
  tearDownDeniedReads,
  getRequestMock,
  makeHttpError,
  settle,
  flushMacrotask,
  refreshToken,
} from "@/clients/qetl/QueryMediator/__tests__/deniedLocationReads.fixtures";
import {
  captureCatalogTestTicket,
  createDeferred,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";

// Registers the fixture's module mocks before any import above loads a client.
await vi.hoisted(async () => {
  await import("./deniedLocationReads.fixtures");
});

beforeEach(setUpDeniedReads);

afterEach(tearDownDeniedReads);

describe("location readers answered 401 after the session's token refreshed", () => {
  it.each(READERS)(
    "keeps access when the $refused request of $label succeeds with the new token",
    async ({ read, refused }) => {
      const requestMock = getRequestMock(refused);
      const answer = createDeferred<never>();
      requestMock.mockReturnValueOnce(answer.promise);
      const ticket = captureCatalogTestTicket();
      const outcome = settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      refreshToken();
      answer.reject(makeHttpError(401));

      expect(await outcome).not.toBeInstanceOf(Error);
      expect(LocationReadScope.isCurrent(ticket)).toBe(true);
    },
  );

  it.each(READERS)(
    "ends the session once when the $refused request of $label is refused with the new token too",
    async ({ read, refused }) => {
      const requestMock = getRequestMock(refused);
      const answer = createDeferred<never>();
      requestMock.mockRejectedValue(makeHttpError(401));
      requestMock.mockReturnValueOnce(answer.promise);
      const generation = LocationReadScope.getSessionGeneration();
      const outcome = settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      refreshToken();
      answer.reject(makeHttpError(401));
      await outcome;

      expect({
        requests: requestMock.mock.calls.length,
        sessionsEnded: LocationReadScope.getSessionGeneration() - generation,
      }).toEqual({ requests: 2, sessionsEnded: 1 });
    },
  );

  it.each(READERS)(
    "ends the session once when the token refreshes again before the $refused request of $label is refused twice",
    async ({ read, refused }) => {
      const requestMock = getRequestMock(refused);
      const answers = [createDeferred<never>(), createDeferred<never>()];
      requestMock.mockRejectedValue(makeHttpError(401));
      answers.forEach(({ promise }) => {
        requestMock.mockReturnValueOnce(promise);
      });
      const generation = LocationReadScope.getSessionGeneration();
      const outcome = settle(read());

      for (const [index, answer] of answers.entries()) {
        await vi.waitFor(() => {
          expect(requestMock).toHaveBeenCalledTimes(index + 1);
        });
        refreshToken();
        answer.reject(makeHttpError(401));
      }
      await outcome;

      expect({
        requests: requestMock.mock.calls.length,
        sessionsEnded: LocationReadScope.getSessionGeneration() - generation,
      }).toEqual({ requests: 2, sessionsEnded: 1 });
    },
  );

  it.each(READERS)(
    "keeps the session when only the dataset's access also changed before the $refused request of $label was refused",
    async ({ read, refused }) => {
      const requestMock = getRequestMock(refused);
      const answer = createDeferred<never>();
      requestMock.mockReturnValueOnce(answer.promise);
      const generation = LocationReadScope.getSessionGeneration();
      const outcome = settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      refreshToken();
      LocationReadScope.revoke(LOCATED_DATASET_ID);
      answer.reject(makeHttpError(401));
      await outcome;
      await flushMacrotask();

      expect(LocationReadScope.getSessionGeneration()).toBe(generation);
    },
  );

  it.each(READERS)(
    "ends access to the dataset when the $refused request of $label is answered 403 instead",
    async ({ read, refused }) => {
      const requestMock = getRequestMock(refused);
      const answer = createDeferred<never>();
      requestMock.mockReturnValueOnce(answer.promise);
      const ticket = captureCatalogTestTicket();
      const outcome = settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      refreshToken();
      answer.reject(makeHttpError(403));
      await outcome;

      expect(LocationReadScope.isCurrent(ticket)).toBe(false);
    },
  );
});
