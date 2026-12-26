import {
  CLAIM_ID,
  createFakeRpcClient,
  JOB_ID,
  makeClaimedJobRow,
  makeClaimRow,
} from "@job-server/jobStore/createSupabaseJobStore/__tests__/createSupabaseJobStore.fixtures";
import { createSupabaseJobStore } from "@job-server/jobStore/createSupabaseJobStore/createSupabaseJobStore";
import { describe, expect, it } from "vitest";
import type { JobHandlerOutcome } from "@job-server/jobHandlers/JobHandler.types";

describe("createSupabaseJobStore RPCs", () => {
  it("returns undefined on an empty claim and attaches an abort signal", async () => {
    const fake = createFakeRpcClient(async () => {
      return { data: [], error: undefined };
    });
    const store = createSupabaseJobStore({ supabaseAdminClient: fake.client });
    await expect(store.claimNext()).resolves.toBeUndefined();
    expect(fake.calls[0]?.functionName).toBe("background_jobs__claim_next");
    expect(fake.calls[0]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("parses a claimed job row with its private claimId", async () => {
    const fake = createFakeRpcClient(async () => {
      return { data: [makeClaimRow()], error: undefined };
    });
    const store = createSupabaseJobStore({ supabaseAdminClient: fake.client });
    await expect(store.claimNext()).resolves.toEqual({
      kind: "claimed",
      claimedJob: {
        job: expect.objectContaining({ id: JOB_ID }),
        payload: { stepCount: 2 },
        state: { completedSteps: 1 },
        claimId: CLAIM_ID,
      },
    });
  });

  it("returns unparseable results for unknown future types and malformed rows", async () => {
    const responses = [
      [makeClaimRow({ job: makeClaimedJobRow({ job_type: "export_report" }) })],
      [
        makeClaimRow({
          job: makeClaimedJobRow({ status: "unexpected_status" }),
        }),
      ],
    ];
    const fake = createFakeRpcClient(async () => {
      return { data: responses.shift(), error: undefined };
    });
    const store = createSupabaseJobStore({ supabaseAdminClient: fake.client });
    await expect(store.claimNext()).resolves.toEqual({
      kind: "unparseable",
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      errorCode: "unsupported_job_type",
    });
    await expect(store.claimNext()).resolves.toEqual({
      kind: "unparseable",
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      errorCode: "invalid_payload",
    });
  });

  it("throws when a claimed row has an unparseable job.id", async () => {
    const fake = createFakeRpcClient(async () => {
      return {
        data: [makeClaimRow({ job: makeClaimedJobRow({ id: "bad" }) })],
        error: undefined,
      };
    });
    const store = createSupabaseJobStore({ supabaseAdminClient: fake.client });
    await expect(store.claimNext()).rejects.toThrow();
  });

  it("maps RPC errors safely without leaking Postgres messages or details", async () => {
    const fake = createFakeRpcClient(async () => {
      return {
        data: null,
        error: {
          code: "57P01",
          message: "Failed near 350 Fifth Avenue",
          details: "Row contained secret value",
          hint: "Internal hint",
        },
      };
    });
    const caught = await createSupabaseJobStore({
      supabaseAdminClient: fake.client,
    })
      .claimNext()
      .catch((error: unknown) => {
        return error;
      });
    expect(caught).toBeInstanceOf(Error);
    expect(caught).toMatchObject({
      message: "Claiming a job failed.",
      code: "57P01",
    });
    expect(JSON.stringify(caught)).not.toContain("Fifth Avenue");
    if (!(caught instanceof Error)) {
      throw new Error("expected an Error");
    }
    expect(caught.message).not.toContain("Fifth Avenue");
  });

  it("sends p_claim_id on heartbeat and returns the boolean response", async () => {
    const results = [true, false];
    const fake = createFakeRpcClient(async () => {
      return { data: results.shift(), error: undefined };
    });
    const store = createSupabaseJobStore({ supabaseAdminClient: fake.client });
    const params = {
      jobId: JOB_ID,
      claimId: CLAIM_ID,
      progressCurrent: 3,
      progressTotal: 10,
    };
    await expect(store.heartbeat(params)).resolves.toBe(true);
    await expect(store.heartbeat(params)).resolves.toBe(false);
    expect(fake.calls[0]).toMatchObject({
      functionName: "background_jobs__heartbeat",
      args: {
        p_job_id: JOB_ID,
        p_claim_id: CLAIM_ID,
        p_progress_current: 3,
        p_progress_total: 10,
      },
    });
    expect(fake.calls[0]?.signal).toBeInstanceOf(AbortSignal);
  });

  it.each<unknown>([null, "true", 1])(
    "throws invalid_response when heartbeat returns non-boolean %j",
    async (badData) => {
      const fake = createFakeRpcClient(async () => {
        return { data: badData, error: undefined };
      });
      const store = createSupabaseJobStore({
        supabaseAdminClient: fake.client,
      });
      await expect(
        store.heartbeat({
          jobId: JOB_ID,
          claimId: CLAIM_ID,
          progressCurrent: 0,
          progressTotal: 1,
        }),
      ).rejects.toMatchObject({ code: "invalid_response" });
    },
  );

  it("sends p_claim_id on saveState and release with abort signals", async () => {
    const fake = createFakeRpcClient(async () => {
      return { data: null, error: undefined };
    });
    const store = createSupabaseJobStore({ supabaseAdminClient: fake.client });
    const params = { jobId: JOB_ID, claimId: CLAIM_ID, state: { step: 2 } };
    await store.saveState(params);
    await store.release(params);
    expect(fake.calls[0]).toMatchObject({
      functionName: "background_jobs__save_state",
      args: { p_job_id: JOB_ID, p_claim_id: CLAIM_ID, p_state: { step: 2 } },
    });
    expect(fake.calls[1]).toMatchObject({
      functionName: "background_jobs__release",
      args: { p_job_id: JOB_ID, p_claim_id: CLAIM_ID, p_state: { step: 2 } },
    });
    expect(fake.calls[0]?.signal).toBeInstanceOf(AbortSignal);
    expect(fake.calls[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it.each<[string, JobHandlerOutcome, Record<string, unknown>]>([
    [
      "succeeded",
      { status: "succeeded", result: { foundCount: 5 } },
      {
        p_job_id: JOB_ID,
        p_claim_id: CLAIM_ID,
        p_status: "succeeded",
        p_result: { foundCount: 5 },
      },
    ],
    [
      "failed with result",
      {
        status: "failed",
        errorCode: "provider_unavailable",
        result: { foundCount: 2 },
      },
      {
        p_job_id: JOB_ID,
        p_claim_id: CLAIM_ID,
        p_status: "failed",
        p_error_code: "provider_unavailable",
        p_result: { foundCount: 2 },
      },
    ],
    [
      "failed without result",
      { status: "failed", errorCode: "gave_up" },
      {
        p_job_id: JOB_ID,
        p_claim_id: CLAIM_ID,
        p_status: "failed",
        p_error_code: "gave_up",
      },
    ],
    [
      "cancelled",
      { status: "cancelled" },
      { p_job_id: JOB_ID, p_claim_id: CLAIM_ID, p_status: "cancelled" },
    ],
  ])(
    "sends exact finish args with p_claim_id for %s",
    async (_label, outcome, expectedArgs) => {
      const fake = createFakeRpcClient(async () => {
        return { data: null, error: undefined };
      });
      const store = createSupabaseJobStore({
        supabaseAdminClient: fake.client,
      });
      await store.finish({ jobId: JOB_ID, claimId: CLAIM_ID, outcome });
      expect(fake.calls[0]?.functionName).toBe("background_jobs__finish");
      expect(fake.calls[0]?.args).toEqual(expectedArgs);
      expect(fake.calls[0]?.signal).toBeInstanceOf(AbortSignal);
    },
  );
});
