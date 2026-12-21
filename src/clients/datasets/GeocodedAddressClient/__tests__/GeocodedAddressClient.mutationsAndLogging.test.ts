import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createTestClient,
  DATASET_ID,
  FICTION,
  MANUAL_PARAMS,
  MANUAL_ROW,
  MANUAL_RPC_BASE,
  spyConsole,
} from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GeocodedAddressClient manual location RPCs", () => {
  it("sends an empty label when matchedLabel is undefined and parses the model", async () => {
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

  it("passes an explicit matchedLabel to rpc_datasets__set_manual_location", async () => {
    const { client, rpc } = createTestClient({ rpcResult: MANUAL_ROW });
    await client.setManualLocation(MANUAL_PARAMS);
    expect(rpc).toHaveBeenCalledWith("rpc_datasets__set_manual_location", {
      ...MANUAL_RPC_BASE,
      p_matched_label: FICTION.matchedLabel,
    });
  });

  it("clears one manual location via rpc_datasets__clear_manual_location", async () => {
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

  it("propagates PostgREST read errors without logging PII markers", async () => {
    const spies = spyConsole();
    const webError = Object.assign(new Error("PostgREST read failed"), {
      code: "42501",
    });
    const { client } = createTestClient({ desktop: false, webError });
    await expect(
      client.withLogger().getAllByDatasetId({ datasetId: DATASET_ID }),
    ).rejects.toBe(webError);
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
    expect(thrown).toBe(rpcError);
    expect((thrown as { hint?: string }).hint).toBe("no_binding");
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
    expect(thrown).toBe(rpcError);
    expect((thrown as { hint?: string }).hint).toBe("dataset_editor_required");
    spies.assertNoMarkers(String(thrown));
  });
});
