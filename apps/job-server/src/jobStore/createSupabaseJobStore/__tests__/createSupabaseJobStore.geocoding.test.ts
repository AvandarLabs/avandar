import {
  bindSupabaseGeocodeStore,
  CLAIM_ID,
  CLAIM_ID_B,
  createFakeRpcClient,
  JOB_ID,
  makeExpectedInspectOk,
  makeInspectOkData,
  makeResolvedFoundAddress,
  makeResolvedNotFoundAddress,
  SUBMISSION_ID,
  VALID_BATCH_ID,
  VALID_DEADLINE_AT,
} from "@job-server/jobStore/createSupabaseJobStore/__tests__/createSupabaseJobStore.fixtures";
import { JOB_STORE_RPC_TIMEOUT_MS } from "@job-server/jobStore/createSupabaseJobStore/createSupabaseJobStore";
import { reconcileGeocodeSubmission } from "@job-server/jobStore/createSupabaseJobStore/reconcileGeocodeSubmission";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GeocodeDatasetStore } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

type ScopedOp = (store: GeocodeDatasetStore) => Promise<{ kind: string }>;

const STALE_INSPECT_RESPONSE = {
  kind: "stale",
  foundCount: 2,
  notFoundCount: 1,
  lookupCount: 3,
} as const;

const ALL_SCOPED_OPS: Array<[string, ScopedOp]> = [
  [
    "inspect",
    (store) => {
      return store.inspect();
    },
  ],
  [
    "reserve",
    (store) => {
      return store.reserve({ level: 0, textRefs: [0, 1], dailyCeiling: 2400 });
    },
  ],
  [
    "authorize",
    (store) => {
      return store.authorize({
        submissionId: SUBMISSION_ID,
        dailyCeiling: 2400,
      });
    },
  ],
  [
    "settle",
    (store) => {
      return store.settle({
        submissionId: SUBMISSION_ID,
        verdict: "accepted",
        batchId: VALID_BATCH_ID,
      });
    },
  ],
  [
    "claimReadRetry",
    (store) => {
      return store.claimReadRetry(SUBMISSION_ID);
    },
  ],
  [
    "upsertProviderResults",
    (store) => {
      return store.upsertProviderResults([makeResolvedFoundAddress()]);
    },
  ],
];

describe("createSupabaseJobStore claim-scoped geocoding store", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("binds two explicit claim UUIDs on one job and sends exact RPC args with 10s deadline", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    const responses: unknown[] = [
      makeInspectOkData(),
      { kind: "reserved", submissionId: SUBMISSION_ID, textRefs: [0, 1] },
      { kind: "dispatch", submissionId: SUBMISSION_ID, textRefs: [0, 1] },
      {
        kind: "accepted",
        batchId: VALID_BATCH_ID,
        deadlineAt: VALID_DEADLINE_AT,
        lookupCount: 2,
      },
      { kind: "refused" },
      { kind: "retry" },
      { kind: "ok", written: 2 },
      STALE_INSPECT_RESPONSE,
    ];
    const fake = createFakeRpcClient(async () => {
      return { data: responses.shift(), error: undefined };
    });
    const storeA = bindSupabaseGeocodeStore({
      client: fake.client,
      claimId: CLAIM_ID,
    });
    const storeB = bindSupabaseGeocodeStore({
      client: fake.client,
      claimId: CLAIM_ID_B,
    });

    await expect(storeA.inspect()).resolves.toEqual(makeExpectedInspectOk());
    await expect(
      storeA.reserve({ level: 0, textRefs: [0, 1], dailyCeiling: 2400 }),
    ).resolves.toEqual({
      kind: "reserved",
      submissionId: SUBMISSION_ID,
      textRefs: [0, 1],
    });
    await expect(
      storeA.authorize({ submissionId: SUBMISSION_ID, dailyCeiling: 2400 }),
    ).resolves.toEqual({
      kind: "dispatch",
      submissionId: SUBMISSION_ID,
      textRefs: [0, 1],
    });
    await expect(
      storeA.settle({
        submissionId: SUBMISSION_ID,
        verdict: "accepted",
        batchId: VALID_BATCH_ID,
      }),
    ).resolves.toEqual({
      kind: "accepted",
      batchId: VALID_BATCH_ID,
      deadlineAt: VALID_DEADLINE_AT,
      lookupCount: 2,
    });
    await expect(
      storeA.settle({ submissionId: SUBMISSION_ID, verdict: "refused" }),
    ).resolves.toEqual({ kind: "refused" });
    await expect(storeA.claimReadRetry(SUBMISSION_ID)).resolves.toEqual({
      kind: "retry",
    });
    await expect(
      storeA.upsertProviderResults([
        makeResolvedFoundAddress(),
        makeResolvedNotFoundAddress(),
      ]),
    ).resolves.toEqual({ kind: "ok", written: 2 });
    await expect(storeB.inspect()).resolves.toEqual(STALE_INSPECT_RESPONSE);

    expect(
      fake.calls.map((call) => {
        return [call.functionName, call.args];
      }),
    ).toEqual([
      [
        "geocoding_submissions__inspect",
        { p_job_id: JOB_ID, p_claim_id: CLAIM_ID },
      ],
      [
        "geocoding_submissions__reserve",
        {
          p_job_id: JOB_ID,
          p_claim_id: CLAIM_ID,
          p_level: 0,
          p_text_refs: [0, 1],
          p_daily_ceiling: 2400,
        },
      ],
      [
        "geocoding_submissions__authorize",
        {
          p_job_id: JOB_ID,
          p_claim_id: CLAIM_ID,
          p_submission_id: SUBMISSION_ID,
          p_daily_ceiling: 2400,
        },
      ],
      [
        "geocoding_submissions__settle",
        {
          p_job_id: JOB_ID,
          p_claim_id: CLAIM_ID,
          p_submission_id: SUBMISSION_ID,
          p_verdict: "accepted",
          p_batch_id: VALID_BATCH_ID,
        },
      ],
      [
        "geocoding_submissions__settle",
        {
          p_job_id: JOB_ID,
          p_claim_id: CLAIM_ID,
          p_submission_id: SUBMISSION_ID,
          p_verdict: "refused",
          p_batch_id: null,
        },
      ],
      [
        "geocoding_submissions__claim_read_retry",
        {
          p_job_id: JOB_ID,
          p_claim_id: CLAIM_ID,
          p_submission_id: SUBMISSION_ID,
        },
      ],
      [
        "datasets__geocoded_addresses__upsert_provider_results",
        {
          p_job_id: JOB_ID,
          p_claim_id: CLAIM_ID,
          p_results: [
            makeResolvedFoundAddress(),
            {
              addressKey: "unknown lane",
              addressText: "Unknown Lane",
              status: "not_found",
              latitude: null,
              longitude: null,
              precision: null,
              matchedLevel: null,
              matchedLabel: null,
              confidence: null,
            },
          ],
        },
      ],
      [
        "geocoding_submissions__inspect",
        { p_job_id: JOB_ID, p_claim_id: CLAIM_ID_B },
      ],
    ]);
    expect(
      fake.calls.every((call) => {
        return call.signal instanceof AbortSignal;
      }),
    ).toBe(true);
    expect(timeoutSpy.mock.calls).toHaveLength(8);
    expect(
      timeoutSpy.mock.calls.every(([ms]) => {
        return ms === JOB_STORE_RPC_TIMEOUT_MS;
      }),
    ).toBe(true);
  });

  it("decodes every non-terminal and quota discriminant across reserve, authorize, settle, and claimReadRetry", async () => {
    const responses: unknown[] = [
      { kind: "refresh" },
      { kind: "allowance_reached" },
      { kind: "daily_capacity_reached" },
      { kind: "geocoding_reconciliation_required" },
      { kind: "refresh" },
      { kind: "geocoding_reconciliation_required" },
      { kind: "geocoding_reconciliation_required" },
      { kind: "exhausted" },
    ];
    const fake = createFakeRpcClient(async () => {
      return { data: responses.shift(), error: undefined };
    });
    const store = bindSupabaseGeocodeStore({ client: fake.client });
    const reserveArgs = { level: 0, textRefs: [0], dailyCeiling: 2400 };
    const authArgs = { submissionId: SUBMISSION_ID, dailyCeiling: 2400 };

    await expect(store.reserve(reserveArgs)).resolves.toEqual({
      kind: "refresh",
    });
    await expect(store.reserve(reserveArgs)).resolves.toEqual({
      kind: "allowance_reached",
    });
    await expect(store.reserve(reserveArgs)).resolves.toEqual({
      kind: "daily_capacity_reached",
    });
    await expect(store.reserve(reserveArgs)).resolves.toEqual({
      kind: "geocoding_reconciliation_required",
    });
    await expect(store.authorize(authArgs)).resolves.toEqual({
      kind: "refresh",
    });
    await expect(store.authorize(authArgs)).resolves.toEqual({
      kind: "geocoding_reconciliation_required",
    });
    await expect(
      store.settle({ submissionId: SUBMISSION_ID, verdict: "ambiguous" }),
    ).resolves.toEqual({ kind: "geocoding_reconciliation_required" });
    await expect(store.claimReadRetry(SUBMISSION_ID)).resolves.toEqual({
      kind: "exhausted",
    });
  });

  it.each(ALL_SCOPED_OPS)(
    "calls onLost before resolving lost and never calls onLost on stale for %s",
    async (label, invoke) => {
      const controller = new AbortController();
      const order: string[] = [];
      const staleResponse =
        label === "inspect" ? STALE_INSPECT_RESPONSE : { kind: "stale" };
      const outcomes = [staleResponse, { kind: "lost" }];
      const fake = createFakeRpcClient(async () => {
        return { data: outcomes.shift(), error: undefined };
      });
      const onLost = vi.fn(() => {
        order.push("onLost");
        controller.abort();
      });
      const store = bindSupabaseGeocodeStore({
        client: fake.client,
        signal: controller.signal,
        onLost,
      });

      await expect(invoke(store)).resolves.toEqual(staleResponse);
      expect(onLost).not.toHaveBeenCalled();

      const lostOutcome = await invoke(store);
      order.push(`returned:${lostOutcome.kind}`);
      expect(lostOutcome).toEqual({ kind: "lost" });
      expect(onLost).toHaveBeenCalledTimes(1);
      expect(controller.signal.aborted).toBe(true);
      expect(order).toEqual(["onLost", "returned:lost"]);
    },
  );

  it("reconciles receipts independently of claims, payloads, and duplicate live settlements", async () => {
    const acceptedReceipt = {
      kind: "accepted",
      batchId: VALID_BATCH_ID,
      deadlineAt: VALID_DEADLINE_AT,
      lookupCount: 3,
    };
    const outcomes = [
      acceptedReceipt,
      acceptedReceipt,
      { kind: "refused" },
      { kind: "geocoding_reconciliation_required" },
      acceptedReceipt,
    ];
    const fake = createFakeRpcClient(async () => {
      return { data: outcomes.shift(), error: undefined };
    });
    const scopedStore = bindSupabaseGeocodeStore({ client: fake.client });
    const reconcile = ({
      verdict,
      batchId,
    }: {
      verdict: "accepted" | "refused" | "ambiguous";
      batchId?: string;
    }) => {
      return reconcileGeocodeSubmission({
        supabaseAdminClient: fake.client,
        submissionId: SUBMISSION_ID,
        verdict,
        ...(batchId === undefined ? {} : { batchId }),
      });
    };

    // Duplicate live settlement followed by independent receipt delivery.
    await expect(
      scopedStore.settle({
        submissionId: SUBMISSION_ID,
        verdict: "accepted",
        batchId: VALID_BATCH_ID,
      }),
    ).resolves.toEqual(acceptedReceipt);
    await expect(
      reconcile({ verdict: "accepted", batchId: VALID_BATCH_ID }),
    ).resolves.toEqual(acceptedReceipt);
    await expect(reconcile({ verdict: "refused" })).resolves.toEqual({
      kind: "refused",
    });
    await expect(reconcile({ verdict: "ambiguous" })).resolves.toEqual({
      kind: "geocoding_reconciliation_required",
    });

    // Deleted payload / post-cancellation reconciliation needs no claim or job.
    await expect(
      reconcile({ verdict: "accepted", batchId: VALID_BATCH_ID }),
    ).resolves.toEqual(acceptedReceipt);

    const reconcileCalls = fake.calls.slice(1);
    expect(reconcileCalls[0]).toMatchObject({
      functionName: "geocoding_submissions__reconcile",
      args: {
        p_submission_id: SUBMISSION_ID,
        p_verdict: "accepted",
        p_batch_id: VALID_BATCH_ID,
      },
    });
    expect(reconcileCalls[1]?.args).toEqual({
      p_submission_id: SUBMISSION_ID,
      p_verdict: "refused",
      p_batch_id: null,
    });
    expect(
      reconcileCalls.every((call) => {
        const keys = Object.keys(Object(call.args));
        return !keys.includes("p_job_id") && !keys.includes("p_claim_id");
      }),
    ).toBe(true);
  });
});
