import { matchLiteral } from "@avandar/utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createTestClient,
  DATASET_ID,
  FICTION,
  MANUAL_PARAMS,
  MANUAL_ROW,
  MANUAL_RPC_BASE,
  MARKERS,
  spyConsole,
} from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GeocodedAddressClient manual location RPCs", () => {
  it("passes an empty matchedLabel and returns a manual location", async () => {
    const { client, rpc } = createTestClient({ rpcResult: MANUAL_ROW });
    const saved = await client.setManualLocation({
      ...MANUAL_PARAMS,
      matchedLabel: undefined,
    });
    expect(rpc).toHaveBeenCalledWith("rpc_datasets__set_manual_location", {
      ...MANUAL_RPC_BASE,
      p_matched_label: "",
    });
    expect([saved.source, saved.precision, saved.matchedLabel]).toEqual([
      "manual",
      undefined,
      FICTION.matchedLabel,
    ]);
  });

  it("keeps an explicit matchedLabel on the set-manual RPC call", async () => {
    const { client, rpc } = createTestClient({ rpcResult: MANUAL_ROW });
    await client.setManualLocation(MANUAL_PARAMS);
    expect(rpc).toHaveBeenCalledWith("rpc_datasets__set_manual_location", {
      ...MANUAL_RPC_BASE,
      p_matched_label: FICTION.matchedLabel,
    });
  });

  it("clears one manual location through the clear-manual RPC", async () => {
    const { client, rpc } = createTestClient({ rpcResult: null });
    await client.clearManualLocation({
      datasetId: DATASET_ID,
      addressKey: FICTION.addressKey,
    });
    expect(rpc).toHaveBeenCalledWith("rpc_datasets__clear_manual_location", {
      p_dataset_id: DATASET_ID,
      p_address_key: FICTION.addressKey,
    });
  });
});

const WEB_ERROR_CASES = [
  {
    errorKind: "constraint error carrying personal data",
    expectedCode: "23514",
    makeError: (dummy: string) => {
      const payload = [dummy, ...MARKERS].join(" ");
      return {
        code: "23514",
        message: payload,
        details: payload,
        hint: payload,
      };
    },
  },
  {
    errorKind: "unrecognized code carrying personal data",
    expectedCode: undefined,
    makeError: (dummy: string) => {
      return { code: dummy, message: dummy, hint: dummy };
    },
  },
  {
    errorKind: "code-less Error",
    expectedCode: undefined,
    makeError: (dummy: string) => {
      return new Error(dummy);
    },
  },
  {
    errorKind: "empty-code object",
    expectedCode: undefined,
    makeError: (dummy: string) => {
      return { code: "", message: dummy, details: dummy, hint: dummy };
    },
  },
  {
    errorKind: "whitespace-code object",
    expectedCode: undefined,
    makeError: (dummy: string) => {
      return { code: "   ", message: dummy, details: dummy, hint: dummy };
    },
  },
];

async function _runErrorOperation(
  options: Readonly<{
    operation:
      | "getAllByDatasetId"
      | "setManualLocation"
      | "clearManualLocation";
    error: unknown;
  }>,
): Promise<unknown> {
  const { operation, error } = options;
  const { client } = createTestClient(
    operation === "getAllByDatasetId"
      ? { desktop: false, webError: error }
      : { rpcError: error },
  );
  const logged = client.withLogger();
  const call = matchLiteral(operation, {
    getAllByDatasetId: () => {
      return logged.getAllByDatasetId({ datasetId: DATASET_ID });
    },
    setManualLocation: () => {
      return logged.setManualLocation(MANUAL_PARAMS);
    },
    clearManualLocation: () => {
      return logged.clearManualLocation({
        datasetId: DATASET_ID,
        addressKey: FICTION.addressKey,
      });
    },
  });
  return call.catch((caught: unknown) => {
    return caught;
  });
}

describe("GeocodedAddressClient logging and error-path PII safety", () => {
  it("logs only datasetId and counts when enabled across reads and mutations", async () => {
    const spies = spyConsole();
    const { client, setDesktop } = createTestClient({
      pages: [[MANUAL_ROW], [MANUAL_ROW]],
      rpcResult: MANUAL_ROW,
    });
    const logged = client.withLogger();
    await logged.getAllByDatasetId({ datasetId: DATASET_ID });
    setDesktop(true);
    await logged.getAllByDatasetId({ datasetId: DATASET_ID });
    await logged.setManualLocation(MANUAL_PARAMS);
    await logged.clearManualLocation({
      datasetId: DATASET_ID,
      addressKey: FICTION.addressKey,
    });
    expect(spies.log).toHaveBeenCalled();
    expect(spies.warn).not.toHaveBeenCalled();
    expect(spies.error).not.toHaveBeenCalled();
    spies.assertNoMarkers();
    const payloads = spies.logPayloads();
    expect(payloads.length).toBeGreaterThan(0);
    payloads.forEach((payload) => {
      expect(payload.datasetId).toBe(DATASET_ID);
      Object.keys(payload).forEach((key) => {
        expect(["datasetId", "count"]).toContain(key);
      });
    });
  });

  it.each([
    { mode: "web", desktop: false },
    { mode: "desktop", desktop: true },
  ])(
    "omits PII markers from errors and logs when $mode read fails Zod validation on PII fields",
    async ({ desktop }) => {
      const spies = spyConsole();
      const badRow = {
        ...MANUAL_ROW,
        status: FICTION.addressText,
        latitude: String(FICTION.latitude),
      };
      const { client } = createTestClient({ desktop, pages: [[badRow]] });
      const thrown = await client
        .withLogger()
        .getAllByDatasetId({ datasetId: DATASET_ID })
        .catch((error: unknown) => {
          return error;
        });
      expect(thrown).toBeInstanceOf(Error);
      spies.assertNoMarkers(`${String(thrown)}\n${JSON.stringify(thrown)}`);
    },
  );

  it("omits PII markers when setManualLocation receives an invalid RPC row", async () => {
    const spies = spyConsole();
    const badRow = {
      ...MANUAL_ROW,
      status: FICTION.addressText,
      latitude: String(FICTION.latitude),
    };
    const { client } = createTestClient({ rpcResult: badRow });
    const thrown = await client
      .withLogger()
      .setManualLocation(MANUAL_PARAMS)
      .catch((error: unknown) => {
        return error;
      });
    expect(thrown).toBeInstanceOf(Error);
    spies.assertNoMarkers(`${String(thrown)}\n${JSON.stringify(thrown)}`);
  });

  it("preserves the permitted PostgREST code with a fixed read message", async () => {
    const spies = spyConsole();
    const webError = Object.assign(new Error("PostgREST read failed"), {
      code: "42501",
    });
    const { client } = createTestClient({ desktop: false, webError });
    await expect(
      client.withLogger().getAllByDatasetId({ datasetId: DATASET_ID }),
    ).rejects.toMatchObject({
      message: "Failed to read found locations",
      code: "42501",
    });
    spies.assertNoMarkers(webError.message);
  });

  it("propagates SQLite read errors without logging PII markers", async () => {
    const spies = spyConsole();
    const sqliteError = new Error("SQLite read failed");
    const { client } = createTestClient({ desktop: true, sqliteError });
    await expect(
      client.withLogger().getAllByDatasetId({ datasetId: DATASET_ID }),
    ).rejects.toBe(sqliteError);
    spies.assertNoMarkers(sqliteError.message);
  });

  it("propagates setManualLocation RPC errors with hint intact and no PII markers", async () => {
    const spies = spyConsole();
    const rpcError = Object.assign(
      new Error("This dataset has no location settings yet"),
      { code: "P0002", hint: "no_binding" },
    );
    const { client } = createTestClient({ rpcError });
    const thrown = await client
      .withLogger()
      .setManualLocation(MANUAL_PARAMS)
      .catch((error: unknown) => {
        return error;
      });
    expect(thrown).not.toBe(rpcError);
    expect(thrown).toMatchObject({
      message: "Failed to save manual location",
      code: "P0002",
      hint: "no_binding",
    });
    spies.assertNoMarkers(String(thrown));
  });

  it("propagates clearManualLocation RPC errors with hint intact and no PII markers", async () => {
    const spies = spyConsole();
    const rpcError = Object.assign(new Error("Editor access is required"), {
      code: "42501",
      hint: "dataset_editor_required",
    });
    const { client } = createTestClient({ rpcError });
    const thrown = await client
      .withLogger()
      .clearManualLocation({
        datasetId: DATASET_ID,
        addressKey: FICTION.addressKey,
      })
      .catch((error: unknown) => {
        return error;
      });
    expect(thrown).not.toBe(rpcError);
    expect(thrown).toMatchObject({
      message: "Failed to clear manual location",
      code: "42501",
      hint: "dataset_editor_required",
    });
    spies.assertNoMarkers(String(thrown));
  });

  it.each(
    [
      {
        operation: "getAllByDatasetId" as const,
        expectedMessage: "Failed to read found locations",
      },
      {
        operation: "setManualLocation" as const,
        expectedMessage: "Failed to save manual location",
      },
      {
        operation: "clearManualLocation" as const,
        expectedMessage: "Failed to clear manual location",
      },
    ].flatMap((entry) => {
      return WEB_ERROR_CASES.map((errorCase) => {
        return { ...entry, ...errorCase };
      });
    }),
  )(
    "throws identical fixed text omitting dummy markers for $operation on $errorKind",
    async ({ operation, expectedMessage, expectedCode, makeError }) => {
      const spies = spyConsole();
      const dummyA = FICTION.addressText;
      const dummyB = "999 Other Dummy Ave";

      const first = await _runErrorOperation({
        operation,
        error: makeError(dummyA),
      });
      const second = await _runErrorOperation({
        operation,
        error: makeError(dummyB),
      });

      expect(first).toBeInstanceOf(Error);
      expect(second).toBeInstanceOf(Error);
      expect((first as Error).message).toBe(expectedMessage);
      expect((second as Error).message).toBe((first as Error).message);

      expect((first as { code?: string }).code).toBe(expectedCode);
      expect(first).not.toHaveProperty("details");
      expect(first).not.toHaveProperty("hint");
      expect(first).not.toHaveProperty("cause");

      const serializedThrown = `${String(first)}\n${JSON.stringify(first)}\n${String(second)}\n${JSON.stringify(second)}`;
      spies.assertNoMarkers(serializedThrown);
      const loggedText = [spies.log, spies.warn, spies.error]
        .flatMap((spy) => {
          return spy.mock.calls.flat();
        })
        .map((entry) => {
          return typeof entry === "string" ? entry : JSON.stringify(entry);
        })
        .join("\n");
      expect(`${serializedThrown}\n${loggedText}`).not.toContain(dummyB);
    },
  );
});
