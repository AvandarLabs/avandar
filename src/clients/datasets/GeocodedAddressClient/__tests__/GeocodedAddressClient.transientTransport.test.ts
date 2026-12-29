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
  getTransientWebTransportReasonFromError,
  isTransientFoundLocationTransportError,
} from "@/clients/datasets/GeocodedAddressClient/awaitSanitizedFoundLocationWebCall";

afterEach(() => {
  vi.restoreAllMocks();
});

function _makeTimeoutError(message: string): DOMException {
  return new DOMException(message, "TimeoutError");
}

function _makeAbortError(message: string): DOMException {
  return new DOMException(message, "AbortError");
}

function _makeNodeNetworkError(code: string): TypeError {
  const cause = Object.assign(
    new Error(`connect ${code} ${FICTION.addressText}`),
    { code },
  );
  return new TypeError(`fetch failed ${FICTION.matchedLabel}`, { cause });
}

function _makeCodedError(
  options: Readonly<{ message: string; code?: string; status?: number }>,
): Error {
  return Object.assign(new Error(options.message), {
    ...(options.code !== undefined ? { code: options.code } : {}),
    ...(options.status !== undefined ? { status: options.status } : {}),
  });
}

function _catchRejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((error: unknown) => {
    return error;
  });
}

describe("GeocodedAddressClient transient transport classification", () => {
  it.each([
    {
      label: "DOMException TimeoutError",
      error: _makeTimeoutError(`Timed out reading ${FICTION.addressText}`),
      isOnline: true,
      expectedReason: "timeout",
    },
    {
      label: "ETIMEDOUT error code",
      error: _makeCodedError({
        message: `ETIMEDOUT ${FICTION.addressText}`,
        code: "ETIMEDOUT",
      }),
      isOnline: true,
      expectedReason: "timeout",
    },
    {
      label: "UND_ERR_CONNECT_TIMEOUT cause code",
      error: _makeNodeNetworkError("UND_ERR_CONNECT_TIMEOUT"),
      isOnline: true,
      expectedReason: "timeout",
    },
    {
      label: "HttpClientError network kind",
      error: new HttpClientError({ kind: "network", method: "GET" }),
      isOnline: true,
      expectedReason: "network",
    },
    {
      label: "TypeError fetch failed with ECONNREFUSED cause",
      error: _makeNodeNetworkError("ECONNREFUSED"),
      isOnline: true,
      expectedReason: "network",
    },
    {
      label: "TypeError fetch failed with ENETUNREACH cause",
      error: _makeNodeNetworkError("ENETUNREACH"),
      isOnline: true,
      expectedReason: "network",
    },
    {
      label: "Chrome Failed to fetch TypeError while offline",
      error: new TypeError(`Failed to fetch: ${FICTION.addressText}`),
      isOnline: false,
      expectedReason: "offline",
    },
    {
      label: "Safari Load failed TypeError while offline",
      error: new TypeError("Load failed"),
      isOnline: false,
      expectedReason: "offline",
    },
    {
      label: "Firefox NetworkError TypeError while offline",
      error: new TypeError("NetworkError when attempting to fetch resource."),
      isOnline: false,
      expectedReason: "offline",
    },
    {
      label: "Node fetch failed TypeError while offline",
      error: new TypeError("fetch failed"),
      isOnline: false,
      expectedReason: "offline",
    },
  ])(
    "tags initial web read $label as transient without retaining cause or PII",
    async ({ error, isOnline, expectedReason }) => {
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

  it.each([
    {
      label: "unknown generic Error while offline",
      error: new Error(`Unknown failure ${FICTION.addressText}`),
      isOnline: false,
      expectedCode: undefined,
    },
    {
      label: "plain Error mimicking fetch message while offline",
      error: new Error("Failed to fetch"),
      isOnline: false,
      expectedCode: undefined,
    },
    {
      label: "online TypeError Failed to fetch without offline signal or code",
      error: new TypeError("Failed to fetch"),
      isOnline: true,
      expectedCode: undefined,
    },
    {
      label: "programming TypeError while offline",
      error: new TypeError("Cannot read properties of undefined"),
      isOnline: false,
      expectedCode: undefined,
    },
    {
      label: "AbortError DOMException while offline",
      error: _makeAbortError(`Aborted ${FICTION.addressText}`),
      isOnline: false,
      expectedCode: undefined,
    },
    {
      label: "fetch TypeError caused by AbortError while offline",
      error: new TypeError("Failed to fetch", {
        cause: _makeAbortError("cancelled"),
      }),
      isOnline: false,
      expectedCode: undefined,
    },
    {
      label: "ABORT_ERR coded error while offline",
      error: _makeCodedError({ message: "aborted", code: "ABORT_ERR" }),
      isOnline: false,
      expectedCode: undefined,
    },
    {
      label: "Postgres 42501 permission denied while offline",
      error: _makeCodedError({
        message: `denied ${FICTION.addressText}`,
        code: "42501",
      }),
      isOnline: false,
      expectedCode: "42501",
    },
    {
      label: "PostgREST PGRST301 JWT error while offline",
      error: _makeCodedError({ message: "JWT expired", code: "PGRST301" }),
      isOnline: false,
      expectedCode: "PGRST301",
    },
    {
      label: "PostgREST PGRST302 JWT error while offline",
      error: _makeCodedError({ message: "JWT missing", code: "PGRST302" }),
      isOnline: false,
      expectedCode: "PGRST302",
    },
    {
      label: "PostgREST PGRST303 JWT error while offline",
      error: _makeCodedError({ message: "JWT invalid", code: "PGRST303" }),
      isOnline: false,
      expectedCode: "PGRST303",
    },
    {
      label: "HTTP 401 unauthorized response while offline",
      error: _makeCodedError({ message: "Unauthorized", status: 401 }),
      isOnline: false,
      expectedCode: undefined,
    },
    {
      label: "HTTP 403 forbidden response while offline",
      error: _makeCodedError({ message: "Forbidden", status: 403 }),
      isOnline: false,
      expectedCode: undefined,
    },
    {
      label: "Postgres 57014 statement timeout",
      error: _makeCodedError({ message: "statement timeout", code: "57014" }),
      isOnline: true,
      expectedCode: undefined,
    },
    {
      label: "PostgrestError carrying Failed to fetch text while offline",
      error: Object.assign(new Error("Failed to fetch"), {
        name: "PostgrestError",
        code: "",
      }),
      isOnline: false,
      expectedCode: undefined,
    },
  ])(
    "does not tag initial web read $label as transient",
    async ({ error, isOnline, expectedCode }) => {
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
    {
      label: "TimeoutError on page 2",
      error: _makeTimeoutError(`Page 2 timed out ${FICTION.addressText}`),
      isOnline: true,
    },
    {
      label: "offline fetch TypeError on page 2",
      error: new TypeError(`Failed to fetch: ${FICTION.addressText}`),
      isOnline: false,
    },
    {
      label: "ETIMEDOUT on page 2",
      error: _makeCodedError({ message: "timed out", code: "ETIMEDOUT" }),
      isOnline: true,
    },
    {
      label: "ECONNREFUSED on page 2",
      error: _makeNodeNetworkError("ECONNREFUSED"),
      isOnline: true,
    },
    {
      label: "HttpClientError network on page 2",
      error: new HttpClientError({ kind: "network", method: "GET" }),
      isOnline: true,
    },
  ])(
    "never tags $label as transient after page 1 has been read",
    async ({ error, isOnline }) => {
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
        rpcError: _makeTimeoutError("Timed out"),
      }).client.setManualLocation(MANUAL_PARAMS),
    );
    const clearThrown = await _catchRejection(
      createTestClient({
        rpcError: _makeTimeoutError("Timed out"),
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
    const unsafeErrors = [
      malformed,
      parseFailure,
      sqliteThrown,
      setThrown,
      clearThrown,
      forged,
    ];
    unsafeErrors.forEach((candidate) => {
      expect(isTransientFoundLocationTransportError(candidate)).toBe(false);
    });
  });

  it("handles cyclic error causes without throwing or misclassifying", () => {
    const cyclic: Record<string, unknown> = { message: "loop" };
    cyclic.cause = cyclic;
    expect(
      getTransientWebTransportReasonFromError({
        error: cyclic,
        isOnline: false,
      }),
    ).toBeUndefined();
  });
});
