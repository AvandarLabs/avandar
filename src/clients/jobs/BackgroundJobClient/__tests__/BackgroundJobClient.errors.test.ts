/*
 * Unit tests for `BackgroundJobClient` error classification, payload
 * validation, parser failures, cancel hints, and wake pass-throughs.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { JobWakeError, SessionExpiredError } from "$/ServerApiClient";
import {
  BACKGROUND_JOB_OPS,
  catchRejection,
  expectClientErrorKind,
  initJobTestSession,
  JOB_1_ID,
  PRIVATE_SENTINEL,
  resetJobTestState,
  runBackgroundJobOp,
  USER_B_ID,
} from "@/clients/jobs/BackgroundJobClient/__tests__/BackgroundJobClient.fixtures";
import { BackgroundJobClient } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";

describe("BackgroundJobClient errors and mutations", () => {
  beforeEach(() => {
    resetJobTestState();
  });

  afterEach(() => {
    resetJobTestState();
    vi.restoreAllMocks();
  });

  it("maps authenticated HTTP 403 on getById to forbidden", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(PRIVATE_SENTINEL, { status: 403 }));
    await initJobTestSession({ fetchImpl });

    expect(
      await expectClientErrorKind(
        BackgroundJobClient.getById({ jobId: JOB_1_ID }),
      ),
    ).toBe("forbidden");
  });

  it("maps HTTP 404 on getById to transient rather than absence", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(PRIVATE_SENTINEL, { status: 404 }));
    await initJobTestSession({ fetchImpl });

    expect(
      await expectClientErrorKind(
        BackgroundJobClient.getById({ jobId: JOB_1_ID }),
      ),
    ).toBe("transient");
  });

  it(
    "maps HTTP 404 on getUnfinishedForCurrentUser to transient",
    async () => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(new Response(PRIVATE_SENTINEL, { status: 404 }));
      await initJobTestSession({ fetchImpl });

      expect(
        await expectClientErrorKind(
          BackgroundJobClient.getUnfinishedForCurrentUser(),
        ),
      ).toBe("transient");
    },
  );

  it.each(BACKGROUND_JOB_OPS)(
    "sanitizes fetch rejection on %s without leaking secrets or absence",
    async (op) => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockRejectedValueOnce(new Error(PRIVATE_SENTINEL));
      await initJobTestSession({ fetchImpl });

      const caught = await catchRejection(runBackgroundJobOp({ op }));

      expect(String(caught)).not.toContain(PRIVATE_SENTINEL);
      expect(caught).not.toHaveProperty("cause");
      if (op === "wake") {
        expect(caught).toBeInstanceOf(JobWakeError);
        expect(caught).toMatchObject({ status: 0 });
      } else {
        expect(caught).toMatchObject({ kind: "transient" });
      }
    },
  );

  it.each([
    { label: "null JSON body", body: null },
    { label: "array containing null", body: [null] },
    {
      label: "row with unknown status",
      body: [createBackgroundJobFixture({ status: "paused" as "queued" })],
    },
  ])(
    "rejects $label on getById as transient rather than absence",
    async ({ body }) => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json(body));
      await initJobTestSession({ fetchImpl });

      expect(
        await expectClientErrorKind(
          BackgroundJobClient.getById({ jobId: JOB_1_ID }),
        ),
      ).toBe("transient");
    },
  );

  it.each([
    { label: "null JSON body", body: null },
    { label: "array containing null", body: [null] },
    {
      label: "another member's row",
      body: [createBackgroundJobFixture({ created_by: USER_B_ID })],
    },
  ])(
    "rejects $label on getUnfinishedForCurrentUser as transient",
    async ({ body }) => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json(body));
      await initJobTestSession({ fetchImpl });

      expect(
        await expectClientErrorKind(
          BackgroundJobClient.getUnfinishedForCurrentUser(),
        ),
      ).toBe("transient");
    },
  );

  it(
    "rejects malformed job IDs before sending any transport request",
    async () => {
      const fetchImpl = vi.fn<typeof fetch>();
      await initJobTestSession({ fetchImpl });
      const badId = "not-a-uuid" as BackgroundJob.Id;

      expect(
        await expectClientErrorKind(
          BackgroundJobClient.getById({ jobId: badId }),
        ),
      ).toBe("transient");
      expect(
        await expectClientErrorKind(
          BackgroundJobClient.cancel({ jobId: badId }),
        ),
      ).toBe("transient");
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );

  it(
    "sanitizes parser throws to transient without logging or leaking",
    async () => {
      const spies = (["error", "warn", "log"] as const).map((level) => {
        return vi.spyOn(console, level).mockImplementation(() => {});
      });
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json([createBackgroundJobFixture()]));
      await initJobTestSession({ fetchImpl });
      vi.spyOn(
        BackgroundJobParsers,
        "fromDBReadToModelRead",
      ).mockImplementationOnce(() => {
        throw new Error(PRIVATE_SENTINEL);
      });

      expect(
        await expectClientErrorKind(
          BackgroundJobClient.getById({ jobId: JOB_1_ID }),
        ),
      ).toBe("transient");
      spies.forEach((spy) => {
        expect(spy).not.toHaveBeenCalled();
      });
    },
  );

  it(
    "passes SessionExpiredError through on unrecoverable 401 reads",
    async () => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(new Response(PRIVATE_SENTINEL, { status: 401 }));
      await initJobTestSession({ fetchImpl });

      expect(
        await catchRejection(BackgroundJobClient.getById({ jobId: JOB_1_ID })),
      ).toBeInstanceOf(SessionExpiredError);
    },
  );

  it("resolves undefined on accepted cancel RPC", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await initJobTestSession({ fetchImpl });

    await expect(
      BackgroundJobClient.cancel({ jobId: JOB_1_ID }),
    ).resolves.toBeUndefined();
  });

  it(
    "maps uniform cancel_not_allowed RPC hint without leaking payload text",
    async () => {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(
        Response.json(
          { hint: "cancel_not_allowed", message: PRIVATE_SENTINEL },
          { status: 403 },
        ),
      );
      await initJobTestSession({ fetchImpl });

      expect(
        await expectClientErrorKind(
          BackgroundJobClient.cancel({ jobId: JOB_1_ID }),
        ),
      ).toBe("cancel_not_allowed");
    },
  );

  it(
    "maps unknown cancel hints to transient without leaking the hint text",
    async () => {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(
        Response.json(
          { hint: `unknown_${PRIVATE_SENTINEL}`, message: PRIVATE_SENTINEL },
          { status: 400 },
        ),
      );
      await initJobTestSession({ fetchImpl });

      expect(
        await expectClientErrorKind(
          BackgroundJobClient.cancel({ jobId: JOB_1_ID }),
        ),
      ).toBe("transient");
    },
  );

  it("resolves undefined on HTTP 204 wake", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await initJobTestSession({ fetchImpl });

    await expect(BackgroundJobClient.wake()).resolves.toBeUndefined();
  });

  it("passes HTTP 503 JobWakeError through without leaking body", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(PRIVATE_SENTINEL, { status: 503 }));
    await initJobTestSession({ fetchImpl });

    const wake503 = await catchRejection(BackgroundJobClient.wake());

    expect(wake503).toBeInstanceOf(JobWakeError);
    expect(wake503).toMatchObject({ status: 503 });
    expect(String(wake503)).not.toContain(PRIVATE_SENTINEL);
  });

  it(
    "passes SessionExpiredError through on unrecoverable 401 wake",
    async () => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(new Response(PRIVATE_SENTINEL, { status: 401 }));
      await initJobTestSession({ fetchImpl });

      expect(await catchRejection(BackgroundJobClient.wake())).toBeInstanceOf(
        SessionExpiredError,
      );
    },
  );
});
