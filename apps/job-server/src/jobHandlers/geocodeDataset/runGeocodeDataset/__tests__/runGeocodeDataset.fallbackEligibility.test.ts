/**
 * Unit tests for `runGeocodeDataset` fallback chain eligibility and durable
 * checkpoint persistence of `resultsByText` before level-1 reserve/authorize.
 */
import {
  BASE_TIME_MS,
  createRunGeocodeDatasetHarness,
  makeChain,
  makeFoundLookup,
  makeMissLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { describe, expect, it } from "vitest";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";
import type { GeocodeSubmissionRecord } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";
import type { RunGeocodeDatasetHarness } from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";

const SUBMISSION_ID_0 = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";
const SUBMISSION_ID_1 = "aaaaaaaa-aaaa-4aaa-8aaa-000000000002";
const DEADLINE_AT = new Date(BASE_TIME_MS + 30 * 60_000).toISOString();

function _makeSubmission(
  overrides: Readonly<Partial<GeocodeSubmissionRecord>>,
): GeocodeSubmissionRecord {
  return {
    submissionId: SUBMISSION_ID_0,
    sequenceNo: 0,
    level: 0,
    textRefs: [0],
    lookupCount: 1,
    firstCount: 1,
    status: "accepted",
    providerBatchId: "batch_l0_persisted",
    deadlineAt: DEADLINE_AT,
    retryUsed: false,
    ...overrides,
  };
}

function _makeSharedChain(options: { key: string; addrText: string }) {
  return makeChain({
    addressKey: options.key,
    levels: [
      { level: 0, text: options.addrText },
      { level: 1, text: "Shared District" },
    ],
  });
}

function _coverKeyBeforeLevel1Authorize(options: {
  getHarness: () => RunGeocodeDatasetHarness;
  addressKey: string;
}) {
  let didCover = false;
  return (params: { submissionId: string }) => {
    const harness = options.getHarness();
    const sub = harness.ledger.submissions.find((entry) => {
      return entry.submissionId === params.submissionId;
    });
    if (sub?.level === 1 && !didCover) {
      didCover = true;
      harness.ledger.setManualLocation({
        addressKey: options.addressKey,
        status: "found",
        latitude: -12.05,
        longitude: -77.05,
        label: "Manual A",
      });
    }
    return undefined;
  };
}

function _getLevel1Ops(events: readonly string[]): string[] {
  return events.filter((entry) => {
    return entry.startsWith("reserve:1:") || entry.includes("000000000002");
  });
}

describe("runGeocodeDataset fallback eligibility and checkpoint evidence", () => {
  it("stops with 1 charge when manual correction covers chain A before authorize under allowance 1", async () => {
    const harness = createRunGeocodeDatasetHarness({
      chains: [
        _makeSharedChain({ key: "k-a", addrText: "Addr A" }),
        _makeSharedChain({ key: "k-b", addrText: "Addr B" }),
      ],
      monthlyAllowance: 1,
      resultsByText: new Map<string, GeocodeLookupResult>([
        ["Addr A", makeMissLookup("Addr A")],
        ["Shared District", makeFoundLookup("Shared District")],
      ]),
      storeHooks: {
        onAuthorize: _coverKeyBeforeLevel1Authorize({
          getHarness: () => {
            return harness;
          },
          addressKey: "k-a",
        }),
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 1,
        remainingCount: 1,
        stoppedReason: "allowance_reached",
      },
    });
    expect(harness.ledger.usageCharges).toBe(1);
    expect(harness.fakeProvider.submittedBatches).toEqual([
      { batchId: "batch_1", texts: ["Addr A"] },
    ]);
    expect(harness.ledger.submissions[1]?.status).toBe("released");
  });

  it("still dispatches shared fallback once for eligible chain C under allowance 2", async () => {
    const harness = createRunGeocodeDatasetHarness({
      chains: [
        _makeSharedChain({ key: "k-a", addrText: "Addr A" }),
        _makeSharedChain({ key: "k-c", addrText: "Addr C" }),
        _makeSharedChain({ key: "k-b", addrText: "Addr B" }),
      ],
      monthlyAllowance: 2,
      resultsByText: new Map<string, GeocodeLookupResult>([
        ["Addr A", makeMissLookup("Addr A")],
        ["Addr C", makeMissLookup("Addr C")],
        ["Shared District", makeFoundLookup("Shared District")],
      ]),
      storeHooks: {
        onAuthorize: _coverKeyBeforeLevel1Authorize({
          getHarness: () => {
            return harness;
          },
          addressKey: "k-a",
        }),
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 2,
        notFoundCount: 0,
        lookupCount: 3,
        remainingCount: 1,
        stoppedReason: "allowance_reached",
      },
    });
    expect(harness.ledger.usageCharges).toBe(3);
    expect(harness.fakeProvider.submittedBatches).toEqual([
      { batchId: "batch_1", texts: ["Addr A", "Addr C"] },
      { batchId: "batch_2", texts: ["Shared District"] },
    ]);
    expect(harness.ledger.addressesByKey.get("k-c")?.status).toBe("found");
    expect(harness.ledger.addressesByKey.has("k-b")).toBe(false);
  });

  it("persists level-0 miss and low-confidence results via saveState before level-1 reserve and authorize", async () => {
    const savedAtReserve: string[] = [];
    const savedAtAuthorize: string[] = [];
    const harness = createRunGeocodeDatasetHarness({
      chains: [
        makeChain({
          addressKey: "k-miss",
          levels: [
            { level: 0, text: "Addr Miss" },
            { level: 1, text: "Dist Miss" },
          ],
        }),
        makeChain({
          addressKey: "k-low",
          levels: [
            { level: 0, text: "Addr LowConf" },
            { level: 1, text: "Dist LowConf" },
          ],
        }),
      ],
      resultsByText: new Map<string, GeocodeLookupResult>([
        ["Addr Miss", makeMissLookup("Addr Miss")],
        ["Addr LowConf", makeFoundLookup("Addr LowConf", { confidence: 0.39 })],
        ["Dist Miss", makeFoundLookup("Dist Miss")],
        ["Dist LowConf", makeFoundLookup("Dist LowConf")],
      ]),
      storeHooks: {
        onReserve: (params) => {
          if (params.level === 1) {
            savedAtReserve.push(
              ...[...harness.ledger.savedResultsByText.keys()].sort(),
            );
          }
          return undefined;
        },
        onAuthorize: (params) => {
          const sub = harness.ledger.submissions.find((entry) => {
            return entry.submissionId === params.submissionId;
          });
          if (sub?.level === 1) {
            savedAtAuthorize.push(
              ...[...harness.ledger.savedResultsByText.keys()].sort(),
            );
          }
          return undefined;
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 2,
        notFoundCount: 0,
        lookupCount: 4,
        remainingCount: 0,
      },
    });
    expect(savedAtReserve).toEqual(["Addr LowConf", "Addr Miss"]);
    expect(savedAtAuthorize).toEqual(["Addr LowConf", "Addr Miss"]);
  });

  it("reuses complete saved checkpoints without re-polling level 0 before level-1 reserve", async () => {
    const harness = createRunGeocodeDatasetHarness({
      chains: [_makeSharedChain({ key: "k1", addrText: "Addr 0" })],
      initialState: {
        level: 1,
        batches: [],
        resultsByText: { "Addr 0": makeMissLookup("Addr 0") },
      },
      initialSubmissions: [_makeSubmission({ textRefs: [0] })],
      resultsByText: new Map([
        ["Shared District", makeFoundLookup("Shared District")],
      ]),
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 2,
        remainingCount: 0,
      },
    });
    expect(harness.fakeProvider.readBatchIds).toEqual(["batch_1"]);
  });

  it("re-polls and saves missing level-0 results before level-1 reserve or resumed hold authorize", async () => {
    const reserveSaved: boolean[] = [];
    const noHoldHarness = createRunGeocodeDatasetHarness({
      chains: [_makeSharedChain({ key: "k1", addrText: "Addr 0" })],
      initialState: { level: 0, batches: [], resultsByText: {} },
      initialSubmissions: [_makeSubmission({ textRefs: [0] })],
      resultsByText: new Map([
        ["Addr 0", makeMissLookup("Addr 0")],
        ["Shared District", makeFoundLookup("Shared District")],
      ]),
      storeHooks: {
        onReserve: (params) => {
          if (params.level === 1) {
            reserveSaved.push(
              noHoldHarness.ledger.savedResultsByText.has("Addr 0"),
            );
          }
          return undefined;
        },
      },
    });
    noHoldHarness.fakeProvider.batchTextsById.set("batch_l0_persisted", [
      "Addr 0",
    ]);

    await expect(noHoldHarness.run()).resolves.toMatchObject({
      status: "succeeded",
    });
    expect(reserveSaved).toEqual([true]);
    expect(noHoldHarness.fakeProvider.readBatchIds).toEqual([
      "batch_l0_persisted",
      "batch_1",
    ]);

    const holdSaved: boolean[] = [];
    const holdHarness = createRunGeocodeDatasetHarness({
      chains: [_makeSharedChain({ key: "k1", addrText: "Addr 0" })],
      initialState: { level: 0, batches: [], resultsByText: {} },
      initialSubmissions: [
        _makeSubmission({ textRefs: [0] }),
        _makeSubmission({
          submissionId: SUBMISSION_ID_1,
          sequenceNo: 1,
          level: 1,
          textRefs: [1],
          firstCount: 0,
          status: "reserved",
          providerBatchId: undefined,
          deadlineAt: undefined,
        }),
      ],
      resultsByText: new Map([
        ["Addr 0", makeMissLookup("Addr 0")],
        ["Shared District", makeFoundLookup("Shared District")],
      ]),
      storeHooks: {
        onAuthorize: () => {
          holdSaved.push(holdHarness.ledger.savedResultsByText.has("Addr 0"));
          return undefined;
        },
      },
    });
    holdHarness.fakeProvider.batchTextsById.set("batch_l0_persisted", [
      "Addr 0",
    ]);

    await expect(holdHarness.run()).resolves.toMatchObject({
      status: "succeeded",
    });
    expect(holdSaved).toEqual([true]);
    expect(holdHarness.fakeProvider.readBatchIds).toEqual([
      "batch_l0_persisted",
      "batch_1",
    ]);
  });

  it("stops with zero level-1 reserve or authorize calls on false progress before saving level-0 results", async () => {
    let progressCalls = 0;
    const harness = createRunGeocodeDatasetHarness({
      chains: [_makeSharedChain({ key: "k1", addrText: "Addr 0" })],
      resultsByText: new Map([
        ["Addr 0", makeMissLookup("Addr 0")],
        ["Shared District", makeFoundLookup("Shared District")],
      ]),
      reportProgress: async (progress) => {
        progressCalls += 1;
        harness.progressReports.push({ ...progress });
        return progressCalls < 5;
      },
    });

    await expect(harness.run()).resolves.toEqual({ status: "cancelled" });
    expect(_getLevel1Ops(harness.ledger.events)).toEqual([]);
    expect(harness.fakeProvider.submittedBatches).toHaveLength(1);
  });

  it("stops with zero level-1 reserve or authorize calls when saveState fails or aborts before saving resultsByText", async () => {
    const failingHarness = createRunGeocodeDatasetHarness({
      chains: [_makeSharedChain({ key: "k1", addrText: "Addr 0" })],
      resultsByText: new Map([
        ["Addr 0", makeMissLookup("Addr 0")],
        ["Shared District", makeFoundLookup("Shared District")],
      ]),
      saveState: async (state) => {
        if ("Addr 0" in state.resultsByText) {
          throw new Error("checkpoint persistence failed");
        }
        failingHarness.savedStates.push(structuredClone(state));
      },
    });
    await expect(failingHarness.run()).rejects.toThrow();
    expect(failingHarness.ledger.savedResultsByText.size).toBe(0);
    expect(_getLevel1Ops(failingHarness.ledger.events)).toEqual([]);

    const abortedHarness = createRunGeocodeDatasetHarness({
      chains: [_makeSharedChain({ key: "k1", addrText: "Addr 0" })],
      resultsByText: new Map([
        ["Addr 0", makeMissLookup("Addr 0")],
        ["Shared District", makeFoundLookup("Shared District")],
      ]),
      saveState: async (state) => {
        if ("Addr 0" in state.resultsByText) {
          abortedHarness.shutdownController.abort();
          return;
        }
        abortedHarness.savedStates.push(structuredClone(state));
      },
    });
    await expect(abortedHarness.run()).resolves.toEqual({
      status: "cancelled",
    });
    expect(abortedHarness.ledger.savedResultsByText.size).toBe(0);
    expect(_getLevel1Ops(abortedHarness.ledger.events)).toEqual([]);
  });
});
