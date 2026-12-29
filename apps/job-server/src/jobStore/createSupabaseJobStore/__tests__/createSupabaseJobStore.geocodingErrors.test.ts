import { getEventListeners } from "node:events";
import {
  bindSupabaseGeocodeStore,
  CLAIM_ID,
  collectUnhandledRejections,
  createFakeRpcClient,
  makeInspectOkData,
  makeResolvedFoundAddress,
  SUBMISSION_ID,
  VALID_BATCH_ID,
  VALID_DEADLINE_AT,
} from "@job-server/jobStore/createSupabaseJobStore/__tests__/createSupabaseJobStore.fixtures";
import { reconcileGeocodeSubmission } from "@job-server/jobStore/createSupabaseJobStore/reconcileGeocodeSubmission";
import { describeErrorForLog } from "@job-server/logging/describeErrorForLog";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GeocodeDatasetStore } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

type ScopedOp = (store: GeocodeDatasetStore) => Promise<unknown>;

const INVALID_SCOPED_CASES: Array<[string, unknown, ScopedOp]> = [
  [
    "unknown inspect kind",
    { kind: "unexpected" },
    (store) => {
      return store.inspect();
    },
  ],
  [
    "extra key on lost",
    { kind: "lost", extra: true },
    (store) => {
      return store.inspect();
    },
  ],
  [
    "string lookupCount coercion",
    { ...makeInspectOkData(), lookupCount: "2" },
    (store) => {
      return store.inspect();
    },
  ],
  [
    "accepted inspect row missing providerBatchId",
    {
      kind: "ok",
      covered: [],
      lookupCount: 1,
      submissions: [
        {
          submissionId: SUBMISSION_ID,
          sequenceNo: 0,
          level: 0,
          textRefs: [0],
          lookupCount: 1,
          firstCount: 1,
          status: "accepted",
          providerBatchId: null,
          deadlineAt: VALID_DEADLINE_AT,
          retryUsed: false,
        },
      ],
    },
    (store) => {
      return store.inspect();
    },
  ],
  [
    "reserve missing submissionId",
    { kind: "reserved", textRefs: [0] },
    (store) => {
      return store.reserve({ level: 0, textRefs: [0], dailyCeiling: 2400 });
    },
  ],
  [
    "authorize non-uuid submissionId",
    { kind: "dispatch", submissionId: "not-a-uuid", textRefs: [0] },
    (store) => {
      return store.authorize({
        submissionId: SUBMISSION_ID,
        dailyCeiling: 2400,
      });
    },
  ],
  [
    "settle accepted URL batchId",
    {
      kind: "accepted",
      batchId: "https://evil.example/350-Fifth-Ave",
      deadlineAt: VALID_DEADLINE_AT,
      lookupCount: 1,
    },
    (store) => {
      return store.settle({
        submissionId: SUBMISSION_ID,
        verdict: "accepted",
        batchId: VALID_BATCH_ID,
      });
    },
  ],
  [
    "settle accepted non-HTTP URI scheme batchId",
    {
      kind: "accepted",
      batchId: "ftp:batch-1",
      deadlineAt: VALID_DEADLINE_AT,
      lookupCount: 1,
    },
    (store) => {
      return store.settle({
        submissionId: SUBMISSION_ID,
        verdict: "accepted",
        batchId: VALID_BATCH_ID,
      });
    },
  ],
  [
    "inspect accepted non-HTTP URI scheme providerBatchId",
    {
      kind: "ok",
      covered: [],
      lookupCount: 1,
      submissions: [
        {
          submissionId: SUBMISSION_ID,
          sequenceNo: 0,
          level: 0,
          textRefs: [0],
          lookupCount: 1,
          firstCount: 1,
          status: "accepted",
          providerBatchId: "ftp:batch-1",
          deadlineAt: VALID_DEADLINE_AT,
          retryUsed: false,
        },
      ],
    },
    (store) => {
      return store.inspect();
    },
  ],
  [
    "claimReadRetry invalid discriminant",
    { kind: "ok" },
    (store) => {
      return store.claimReadRetry(SUBMISSION_ID);
    },
  ],
  [
    "upsert negative written count",
    { kind: "ok", written: -1 },
    (store) => {
      return store.upsertProviderResults([makeResolvedFoundAddress()]);
    },
  ],
];

describe("createSupabaseJobStore geocoding validation, errors, and abort safety", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(INVALID_SCOPED_CASES)(
    "rejects invalid payload (%s) with sanitized invalid_response error",
    async (_label, badData, invoke) => {
      const onLost = vi.fn();
      const fake = createFakeRpcClient(async () => {
        return { data: badData, error: undefined };
      });
      const store = bindSupabaseGeocodeStore({ client: fake.client, onLost });
      const err = await invoke(store).catch((caught: unknown) => {
        return caught;
      });
      expect(err).toMatchObject({
        name: "GeocodeStoreError",
        code: "invalid_response",
      });
      expect(describeErrorForLog(err)).toEqual({
        errorName: "GeocodeStoreError",
        errorCode: "invalid_response",
      });
      expect(JSON.stringify(err)).not.toContain("Fifth");
      expect(onLost).not.toHaveBeenCalled();
    },
  );

  it("sanitizes malicious upstream errors and maps 22023 to location_invalid on upsert", async () => {
    const sentinel = "SENTINEL_350_FIFTH_AVE";
    const rpcErrFake = createFakeRpcClient(async () => {
      return {
        data: null,
        error: {
          code: `EVIL_${sentinel}_${CLAIM_ID}`,
          message: `Msg ${sentinel}`,
          details: `Details ${CLAIM_ID}`,
          hint: `Hint ${sentinel}`,
        },
      };
    });
    const thrownFake = createFakeRpcClient(async () => {
      throw Object.assign(new Error(`Boom ${sentinel}`), {
        name: `MaliciousName_${sentinel}`,
        code: `MaliciousCode_${CLAIM_ID}`,
      });
    });
    const locationInvalidFake = createFakeRpcClient(async () => {
      return {
        data: null,
        error: { code: "22023", message: `Bad ${sentinel}` },
      };
    });

    const err1 = await bindSupabaseGeocodeStore({ client: rpcErrFake.client })
      .inspect()
      .catch((caught: unknown) => {
        return caught;
      });
    const err2 = await bindSupabaseGeocodeStore({ client: thrownFake.client })
      .reserve({ level: 0, textRefs: [0], dailyCeiling: 2400 })
      .catch((caught: unknown) => {
        return caught;
      });
    const err3 = await reconcileGeocodeSubmission({
      supabaseAdminClient: thrownFake.client,
      submissionId: SUBMISSION_ID,
      verdict: "ambiguous",
    }).catch((caught: unknown) => {
      return caught;
    });
    const err4 = await bindSupabaseGeocodeStore({
      client: locationInvalidFake.client,
    })
      .upsertProviderResults([makeResolvedFoundAddress()])
      .catch((caught: unknown) => {
        return caught;
      });

    [err1, err2, err3].forEach((err) => {
      expect(describeErrorForLog(err)).toEqual({
        errorName: "GeocodeStoreError",
        errorCode: "rpc_failed",
      });
      expect(String(err)).not.toContain(sentinel);
      expect(String(err)).not.toContain(CLAIM_ID);
    });
    expect(describeErrorForLog(err4)).toEqual({
      errorName: "GeocodeStoreError",
      errorCode: "location_invalid",
    });
    expect(String(err4)).not.toContain(sentinel);
  });

  it("skips RPC when pre-aborted, rechecks abort after await, and bounds non-cooperative RPCs", async () => {
    const preAborted = new AbortController();
    preAborted.abort();
    const preFake = createFakeRpcClient(async () => {
      return { data: makeInspectOkData(), error: undefined };
    });
    await expect(
      bindSupabaseGeocodeStore({
        client: preFake.client,
        signal: preAborted.signal,
      }).inspect(),
    ).rejects.toMatchObject({ name: "GeocodeStoreError", code: "aborted" });
    expect(preFake.calls).toEqual([]);

    // Abort during same-tick RPC resolution must throw aborted without onLost.
    const racingCaller = new AbortController();
    const onLost = vi.fn();
    const racingFake = createFakeRpcClient(async () => {
      racingCaller.abort();
      return { data: { kind: "lost" }, error: undefined };
    });
    await expect(
      bindSupabaseGeocodeStore({
        client: racingFake.client,
        signal: racingCaller.signal,
        onLost,
      }).inspect(),
    ).rejects.toMatchObject({ name: "GeocodeStoreError", code: "aborted" });
    expect(onLost).not.toHaveBeenCalled();

    const rejections = await collectUnhandledRejections(async () => {
      const caller = new AbortController();
      const lateAbort = Promise.withResolvers<never>();
      const abortFake = createFakeRpcClient(async () => {
        return await lateAbort.promise;
      });
      const pendingAbort = bindSupabaseGeocodeStore({
        client: abortFake.client,
        signal: caller.signal,
        rpcTimeoutMs: 5_000,
      }).inspect();
      caller.abort();
      await expect(pendingAbort).rejects.toMatchObject({
        name: "GeocodeStoreError",
        code: "aborted",
      });
      expect(getEventListeners(caller.signal, "abort")).toEqual([]);
      lateAbort.reject(new Error("Late rejection after abort"));

      const lateTimeout = Promise.withResolvers<never>();
      const timeoutFake = createFakeRpcClient(async () => {
        return await lateTimeout.promise;
      });
      await expect(
        bindSupabaseGeocodeStore({
          client: timeoutFake.client,
          rpcTimeoutMs: 20,
        }).inspect(),
      ).rejects.toMatchObject({ name: "GeocodeStoreError", code: "timeout" });
      lateTimeout.reject(new Error("Late rejection after timeout"));
    });
    expect(rejections).toEqual([]);
  });

  it("rejects claim-scoped discriminants on reconcile and never releases unresolved dispatches on abort", async () => {
    const responses = [{ kind: "lost" }, { kind: "stale" }];
    const fake = createFakeRpcClient(async () => {
      return { data: responses.shift(), error: undefined };
    });

    await expect(
      reconcileGeocodeSubmission({
        supabaseAdminClient: fake.client,
        submissionId: SUBMISSION_ID,
        verdict: "ambiguous",
      }),
    ).rejects.toMatchObject({
      name: "GeocodeStoreError",
      code: "invalid_response",
    });
    await expect(
      reconcileGeocodeSubmission({
        supabaseAdminClient: fake.client,
        submissionId: SUBMISSION_ID,
        verdict: "ambiguous",
      }),
    ).rejects.toMatchObject({
      name: "GeocodeStoreError",
      code: "invalid_response",
    });

    const aborted = new AbortController();
    aborted.abort();
    const callsBeforeAbort = fake.calls.length;
    await expect(
      reconcileGeocodeSubmission({
        supabaseAdminClient: fake.client,
        submissionId: SUBMISSION_ID,
        verdict: "ambiguous",
        signal: aborted.signal,
      }),
    ).rejects.toMatchObject({ name: "GeocodeStoreError", code: "aborted" });
    expect(fake.calls).toHaveLength(callsBeforeAbort);

    const hung = createFakeRpcClient(async () => {
      return await new Promise(() => {});
    });
    await expect(
      reconcileGeocodeSubmission({
        supabaseAdminClient: hung.client,
        submissionId: SUBMISSION_ID,
        verdict: "ambiguous",
        rpcTimeoutMs: 20,
      }),
    ).rejects.toMatchObject({ name: "GeocodeStoreError", code: "timeout" });
  });

  it("rejects bare stale inspect payloads missing authoritative count fields", async () => {
    const fake = createFakeRpcClient(async () => {
      return { data: { kind: "stale" }, error: undefined };
    });

    await expect(
      bindSupabaseGeocodeStore({ client: fake.client }).inspect(),
    ).rejects.toMatchObject({
      name: "GeocodeStoreError",
      code: "invalid_response",
    });
  });
});
