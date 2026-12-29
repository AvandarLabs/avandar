/*
 * Unit tests for `BackgroundJobClient` read parsing, pagination, viewer reads,
 * and session-state gating on unfinished reads.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import {
  configureJobTestTransport,
  expectClientErrorKind,
  initJobTestSession,
  JOB_1_ID,
  JOB_2_ID,
  MISSING_JOB_ID,
  resetJobTestState,
  USER_B_ID,
} from "@/clients/jobs/BackgroundJobClient/__tests__/BackgroundJobClient.fixtures";
import {
  BackgroundJobClient,
  forJobSession,
} from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";

const RUN_TIMESTAMP = "2026-12-20T10:00:05+00:00";

describe("BackgroundJobClient reads", () => {
  beforeEach(() => {
    resetJobTestState();
  });

  afterEach(() => {
    resetJobTestState();
    vi.restoreAllMocks();
  });

  it("converts nullable queued columns to undefined on getById", async () => {
    const queuedRow = createBackgroundJobFixture();
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json([queuedRow]));
    await initJobTestSession({ fetchImpl });

    const job = await BackgroundJobClient.getById({ jobId: JOB_1_ID });

    expect(job).toEqual(BackgroundJobParsers.fromDBReadToModelRead(queuedRow));
    expect(job).toMatchObject({ id: JOB_1_ID, heartbeatAt: undefined });
  });

  it(
    "parses running job progress and offset timestamps on getById",
    async () => {
      const runningRow = createBackgroundJobFixture({
        status: "running",
        attempt_count: 1,
        progress_current: 4,
        progress_total: 10,
        started_at: RUN_TIMESTAMP,
        heartbeat_at: "2026-12-20T10:00:20+00:00",
      });
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json([runningRow]));
      await initJobTestSession({ fetchImpl });

      const job = await BackgroundJobClient.getById({ jobId: JOB_1_ID });

      expect(job).toEqual(
        BackgroundJobParsers.fromDBReadToModelRead(runningRow),
      );
    },
  );

  it(
    "preserves stored result keys and null datasetId on terminal rows",
    async () => {
      const terminalRow = createBackgroundJobFixture({
        status: "succeeded",
        dataset_id: null,
        finished_at: "2026-12-20T10:05:00+00:00",
        result: {
          foundCount: 2,
          notFoundCount: 1,
          lookupCount: 3,
          remainingCount: 0,
          stoppedReason: "allowance_reached",
        },
      });
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json([terminalRow]));
      await initJobTestSession({ fetchImpl });

      const job = await BackgroundJobClient.getById({ jobId: JOB_1_ID });

      expect(job).toEqual(
        BackgroundJobParsers.fromDBReadToModelRead(terminalRow),
      );
      expect(job?.datasetId).toBeUndefined();
      expect(job?.result).toEqual(terminalRow.result);
    },
  );

  it("allows a viewer to read another member's visible job by ID", async () => {
    const viewerRow = createBackgroundJobFixture({ created_by: USER_B_ID });
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json([viewerRow]));
    await initJobTestSession({ fetchImpl });

    const job = await BackgroundJobClient.getById({ jobId: JOB_1_ID });

    expect(job).toEqual(BackgroundJobParsers.fromDBReadToModelRead(viewerRow));
  });

  it(
    "resolves undefined when getById receives an empty 200 array",
    async () => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json([]));
      await initJobTestSession({ fetchImpl });

      const missing = await BackgroundJobClient.getById({
        jobId: MISSING_JOB_ID,
      });

      expect(missing).toBeUndefined();
    },
  );

  it(
    "returns multi-page unfinished jobs in oldest-to-newest server order",
    async () => {
      const oldestRow = createBackgroundJobFixture({
        id: JOB_1_ID,
        created_at: "2026-12-20T10:00:00+00:00",
      });
      const newestRow = createBackgroundJobFixture({
        id: JOB_2_ID,
        status: "running",
        created_at: RUN_TIMESTAMP,
      });
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json([oldestRow]))
        .mockResolvedValueOnce(Response.json([newestRow]))
        .mockResolvedValueOnce(Response.json([]));
      await initJobTestSession({ fetchImpl });

      const list = await BackgroundJobClient.getUnfinishedForCurrentUser();

      expect(list).toEqual([
        BackgroundJobParsers.fromDBReadToModelRead(oldestRow),
        BackgroundJobParsers.fromDBReadToModelRead(newestRow),
      ]);
      expect(fetchImpl).toHaveBeenCalledTimes(3);
    },
  );

  it(
    "returns an empty list with zero sends when confirmed signed out",
    async () => {
      const signedOutSends = vi.fn<typeof fetch>();
      await initJobTestSession({ fetchImpl: signedOutSends });
      JobSession.observe("SIGNED_OUT", undefined);

      const list = await BackgroundJobClient.getUnfinishedForCurrentUser();

      expect(list).toEqual([]);
      expect(signedOutSends).toHaveLength(0);
    },
  );

  it("rejects signed-out getById as unavailable with zero sends", async () => {
    const sends = vi.fn<typeof fetch>();
    await initJobTestSession({ fetchImpl: sends });
    JobSession.observe("SIGNED_OUT", undefined);

    expect(
      await expectClientErrorKind(
        BackgroundJobClient.getById({ jobId: JOB_1_ID }),
      ),
    ).toBe("unavailable");
    expect(sends).toHaveLength(0);
  });

  it(
    "rejects direct unfinished reads as unavailable when suspended",
    async () => {
      const sends = vi.fn<typeof fetch>();
      const ticket = await initJobTestSession({ fetchImpl: sends });
      JobSession.suspend(ticket);

      expect(JobSession.getSnapshot().state).toBe("suspended");
      expect(
        await expectClientErrorKind(
          BackgroundJobClient.getUnfinishedForCurrentUser(),
        ),
      ).toBe("unavailable");
      expect(sends).toHaveLength(0);
    },
  );

  it(
    "rejects direct unfinished reads as unavailable while checking",
    async () => {
      const sends = vi.fn<typeof fetch>();
      configureJobTestTransport({ fetchImpl: sends });

      expect(JobSession.getSnapshot().state).toBe("checking");
      expect(
        await expectClientErrorKind(
          BackgroundJobClient.getUnfinishedForCurrentUser(),
        ),
      ).toBe("unavailable");
      expect(sends).toHaveLength(0);
    },
  );

  it(
    "rejects unfinished reads during auth transition as unavailable",
    async () => {
      const sends = vi.fn<typeof fetch>();
      await initJobTestSession({ fetchImpl: sends });
      JobSession.beginTransition();

      expect(
        await expectClientErrorKind(
          BackgroundJobClient.getUnfinishedForCurrentUser(),
        ),
      ).toBe("unavailable");
      expect(sends).toHaveLength(0);
    },
  );

  it(
    "rejects ticket-bound unfinished reads as stale after sign-out",
    async () => {
      const ticket = await initJobTestSession();
      const sends = vi.fn<typeof fetch>();
      configureJobTestTransport({ fetchImpl: sends });
      JobSession.observe("SIGNED_OUT", undefined);

      expect(
        await expectClientErrorKind(
          forJobSession(ticket).getUnfinishedForCurrentUser(),
        ),
      ).toBe("stale");
      expect(sends).toHaveLength(0);
    },
  );
});
