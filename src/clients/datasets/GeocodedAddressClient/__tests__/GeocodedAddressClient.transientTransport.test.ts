import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpClientError } from "$/utils/HttpClientFactory/HttpClientError";
import {
  createTestClient,
  DATASET_ID,
  FICTION,
  MANUAL_PARAMS,
  MANUAL_ROW,
  R0,
  R1,
  spyConsole,
} from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import {
  makeCodedError,
  makeNodeNetworkError,
  makeTimeoutError,
  NON_TRANSIENT_TRANSPORT_CASES,
  TRANSIENT_TRANSPORT_CASES,
} from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.transientTransport.cases";
import {
  getHttpAuthDeniedStatusFromError,
  getTransientWebTransportReasonFromError,
  isLocationAuthDeniedError,
  isTransientFoundLocationTransportError,
  LocationAuthDeniedError,
} from "@/clients/datasets/GeocodedAddressClient/awaitSanitizedFoundLocationWebCall";
import type { LocationAuthDeniedStatus } from "@/clients/datasets/GeocodedAddressClient/awaitSanitizedFoundLocationWebCall";

afterEach(() => {
  vi.restoreAllMocks();
});

function _makeStatusDeniedError(status: LocationAuthDeniedStatus): Error {
  return Object.assign(new Error(`HTTP ${status} ${FICTION.addressText}`), {
    status,
    details: FICTION.matchedLabel,
    hint: "secret",
  });
}

function _makePostgrestAuthResponse(status: LocationAuthDeniedStatus) {
  return {
    data: null,
    error: {
      message: `HTTP ${status} ${FICTION.addressText}`,
      details: FICTION.matchedLabel,
    },
    status,
  };
}

function _catchRejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((error: unknown) => {
    return error;
  });
}

describe("GeocodedAddressClient transient transport classification", () => {
  it.each(TRANSIENT_TRANSPORT_CASES)(
    "tags initial web read %s as transient without retaining cause or PII",
    async (_label, error, isOnline, expectedReason) => {
      const spies = spyConsole();
      const { client } = createTestClient({
        desktop: false,
        webError: error,
        isOnline: () => {
          return isOnline;
        },
      });
      const thrown = await _catchRejection(
        client.withLogger().getAllByDatasetId({ datasetId: DATASET_ID }),
      );
      expect(isTransientFoundLocationTransportError(thrown)).toBe(true);
      expect(thrown).toMatchObject({
        name: "FoundLocationTransientTransportError",
        message: "Failed to read found locations",
        reason: expectedReason,
      });
      expect(thrown).not.toHaveProperty("cause");
      expect(thrown).not.toHaveProperty("code");
      expect(thrown).not.toHaveProperty("details");
      expect(thrown).not.toHaveProperty("hint");
      spies.assertNoMarkers(`${String(thrown)}\n${JSON.stringify(thrown)}`);
    },
  );

  it.each(NON_TRANSIENT_TRANSPORT_CASES)(
    "does not tag initial web read %s as transient",
    async (_label, error, isOnline, expectedCode) => {
      const spies = spyConsole();
      const { client } = createTestClient({
        desktop: false,
        webError: error,
        isOnline: () => {
          return isOnline as boolean;
        },
      });
      const thrown = await _catchRejection(
        client.withLogger().getAllByDatasetId({ datasetId: DATASET_ID }),
      );
      expect(isTransientFoundLocationTransportError(thrown)).toBe(false);
      expect(thrown).toBeInstanceOf(Error);
      expect((thrown as Error).name).toBe("Error");
      expect((thrown as Error).message).toBe("Failed to read found locations");
      expect((thrown as { code?: string }).code).toBe(expectedCode);
      expect(thrown).not.toHaveProperty("reason");
      expect(thrown).not.toHaveProperty("cause");
      spies.assertNoMarkers(`${String(thrown)}\n${JSON.stringify(thrown)}`);
    },
  );

  it.each([
    ["rejected HTTP 401", "error", 401],
    ["rejected HTTP 403", "error", 403],
    ["PostgREST HTTP 401 without code", "response", 401],
    ["PostgREST HTTP 403 without code", "response", 403],
  ] as const)(
    "throws PII-free LocationAuthDeniedError on %s",
    async (_label, kind, status) => {
      const spies = spyConsole();
      const { client } = createTestClient({
        desktop: false,
        ...(kind === "error"
          ? { webError: _makeStatusDeniedError(status) }
          : { webResponse: _makePostgrestAuthResponse(status) }),
        isOnline: () => {
          return false;
        },
      });
      const thrown = await _catchRejection(
        client.withLogger().getAllByDatasetId({ datasetId: DATASET_ID }),
      );
      expect(isTransientFoundLocationTransportError(thrown)).toBe(false);
      expect(isLocationAuthDeniedError(thrown)).toBe(true);
      expect(thrown).toBeInstanceOf(LocationAuthDeniedError);
      expect(thrown).toMatchObject({
        name: "LocationAuthDeniedError",
        message: "Failed to read found locations",
        status,
      });
      expect(thrown).not.toHaveProperty("cause");
      expect(thrown).not.toHaveProperty("details");
      expect(thrown).not.toHaveProperty("hint");
      expect(thrown).not.toHaveProperty("code");
      spies.assertNoMarkers(`${String(thrown)}\n${JSON.stringify(thrown)}`);
    },
  );

  it.each([
    [
      "TimeoutError on page 2",
      makeTimeoutError(`Page 2 timed out ${FICTION.addressText}`),
      true,
    ],
    [
      "offline fetch TypeError on page 2",
      new TypeError(`Failed to fetch: ${FICTION.addressText}`),
      false,
    ],
    [
      "ETIMEDOUT on page 2",
      makeCodedError({ message: "timed out", code: "ETIMEDOUT" }),
      true,
    ],
    ["ECONNREFUSED on page 2", makeNodeNetworkError("ECONNREFUSED"), true],
    [
      "HttpClientError network on page 2",
      new HttpClientError({ kind: "network", method: "GET" }),
      true,
    ],
  ] as const)(
    "never tags %s as transient after page 1 has been read",
    async (_label, error, isOnline) => {
      const spies = spyConsole();
      const { client } = createTestClient({
        desktop: false,
        isOnline: () => {
          return isOnline;
        },
        onPage: (lastId) => {
          if (lastId === undefined) {
            return [R0, R1];
          }
          throw error;
        },
        pageSize: 2,
      });
      const thrown = await _catchRejection(
        client.withLogger().getAllByDatasetId({ datasetId: DATASET_ID }),
      );
      expect(isTransientFoundLocationTransportError(thrown)).toBe(false);
      expect(thrown).toBeInstanceOf(Error);
      expect((thrown as Error).name).toBe("Error");
      expect((thrown as Error).message).toBe("Failed to read found locations");
      expect(thrown).not.toHaveProperty("reason");
      expect(thrown).not.toHaveProperty("cause");
      spies.assertNoMarkers(`${String(thrown)}\n${JSON.stringify(thrown)}`);
    },
  );

  it("never tags malformed, parse, SQLite, mutation, or forged errors as transient", async () => {
    const malformed = await _catchRejection(
      createTestClient({ desktop: false, pages: [null] }).readAll(),
    );
    const parseFailure = await _catchRejection(
      createTestClient({
        desktop: false,
        pages: [[{ ...MANUAL_ROW, status: "bad" }]],
      }).readAll(),
    );
    const sqliteError = new Error("SQLite read failed");
    const sqliteThrown = await _catchRejection(
      createTestClient({ desktop: true, sqliteError }).readAll(),
    );
    const setThrown = await _catchRejection(
      createTestClient({
        rpcError: makeTimeoutError("Timed out"),
      }).client.setManualLocation(MANUAL_PARAMS),
    );
    const clearThrown = await _catchRejection(
      createTestClient({
        rpcError: makeTimeoutError("Timed out"),
      }).client.clearManualLocation({
        datasetId: DATASET_ID,
        addressKey: FICTION.addressKey,
      }),
    );
    const forged = Object.assign(new Error("Failed to read found locations"), {
      name: "FoundLocationTransientTransportError",
      reason: "offline",
    });
    expect(sqliteThrown).toBe(sqliteError);
    [
      malformed,
      parseFailure,
      sqliteThrown,
      setThrown,
      clearThrown,
      forged,
    ].forEach((candidate) => {
      expect(isTransientFoundLocationTransportError(candidate)).toBe(false);
    });
  });

  it("returns no transport or authentication reason for cyclic error causes", () => {
    const cyclic: Record<string, unknown> = { message: "loop" };
    cyclic.cause = cyclic;
    expect(
      getTransientWebTransportReasonFromError({
        error: cyclic,
        isOnline: false,
      }),
    ).toBeUndefined();
    expect(getHttpAuthDeniedStatusFromError(cyclic)).toBeUndefined();
  });
});
