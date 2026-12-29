/*
 * Unit tests for mid-flight fencing across all four operations, post-await
 * staleness on failure replies, and desktop IPC execution.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { JobTransport, JobWakeError } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import {
  BACKGROUND_JOB_OPS,
  catchRejection,
  configureJobTestTransport,
  expectClientErrorKind,
  initJobTestSession,
  JOB_1_ID,
  makeDeferred,
  resetJobTestState,
  runBackgroundJobOp,
  USER_B_ID,
} from "@/clients/jobs/BackgroundJobClient/__tests__/BackgroundJobClient.fixtures";
import { forJobSession } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { Platform } from "$/platform/types/Platform.types";

describe("BackgroundJobClient fencing and desktop IPC", () => {
  beforeEach(() => {
    resetJobTestState();
  });

  afterEach(() => {
    resetJobTestState();
    vi.restoreAllMocks();
  });

  it.each(BACKGROUND_JOB_OPS)(
    "rejects %s as stale when platform flips between invoke and send",
    async (op) => {
      const desktopFn = vi.fn().mockReturnValue(false);
      const platformGate = makeDeferred<Platform>();
      const fetchImpl = vi.fn<typeof fetch>();
      await initJobTestSession({ fetchImpl });
      configureJobTestTransport({
        isDesktopHost: desktopFn,
        waitForPlatform: vi.fn().mockReturnValue(platformGate.promise),
        fetchImpl,
      });

      const pending = runBackgroundJobOp({ op });
      desktopFn.mockReturnValue(true);
      platformGate.resolve("desktop");

      expect(await expectClientErrorKind(pending)).toBe("stale");
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );

  it.each(BACKGROUND_JOB_OPS)(
    "rejects %s as stale when the signed-in user switches mid-fetch",
    async (op) => {
      const fetchGate = makeDeferred<Response>();
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockReturnValue(fetchGate.promise);
      await initJobTestSession({ fetchImpl });

      const pending = runBackgroundJobOp({ op });
      await vi.waitFor(() => {
        expect(fetchImpl).toHaveBeenCalledTimes(1);
      });
      JobSession.observe("SIGNED_IN", USER_B_ID);
      const reply =
        op === "wake" || op === "cancel"
          ? new Response(null, { status: 204 })
          : Response.json([]);
      fetchGate.resolve(reply);

      expect(await expectClientErrorKind(pending)).toBe("stale");
    },
  );

  it.each(BACKGROUND_JOB_OPS)(
    "rejects %s as unavailable when going offline during platform check",
    async (op) => {
      const onlineFn = vi.fn().mockReturnValue(true);
      const platformGate = makeDeferred<Platform>();
      const fetchImpl = vi.fn<typeof fetch>();
      await initJobTestSession({ fetchImpl, isOnline: onlineFn });
      configureJobTestTransport({
        isOnline: onlineFn,
        waitForPlatform: vi.fn().mockReturnValue(platformGate.promise),
        fetchImpl,
      });

      const pending = runBackgroundJobOp({ op });
      onlineFn.mockReturnValue(false);
      platformGate.resolve("web");

      const caught = await catchRejection(pending);
      expect(caught).toMatchObject({ kind: "unavailable" });
      expect(caught).not.toMatchObject({ status: 503 });
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );

  it.each(BACKGROUND_JOB_OPS)(
    "rejects %s as unavailable when going offline while fetch is in flight",
    async (op) => {
      const onlineFn = vi.fn().mockReturnValue(true);
      const fetchGate = makeDeferred<Response>();
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockReturnValue(fetchGate.promise);
      await initJobTestSession({ fetchImpl, isOnline: onlineFn });

      const pending = runBackgroundJobOp({ op });
      await vi.waitFor(() => {
        expect(fetchImpl).toHaveBeenCalledTimes(1);
      });
      onlineFn.mockReturnValue(false);
      const reply =
        op === "wake" || op === "cancel"
          ? new Response(null, { status: 204 })
          : Response.json([]);
      fetchGate.resolve(reply);

      const caught = await catchRejection(pending);
      expect(caught).toMatchObject({ kind: "unavailable" });
      expect(caught).not.toMatchObject({ status: 503 });
    },
  );

  it.each(BACKGROUND_JOB_OPS)(
    "forwards an already aborted signal on %s without sending",
    async (op) => {
      const fetchImpl = vi.fn<typeof fetch>();
      const ticket = await initJobTestSession({ fetchImpl });
      const controller = new AbortController();
      controller.abort();

      const caught = await catchRejection(
        runBackgroundJobOp({ op, ticket, signal: controller.signal }),
      );

      expect(caught).toMatchObject(
        op === "wake" ? { status: 0 } : { kind: "transient" },
      );
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );

  it.each([
    {
      label: "HTTP 403 on getById",
      op: "getById" as const,
      reply: { kind: "failure", reason: "http", status: 403, data: null },
    },
    {
      label: "HTTP 500 on getUnfinishedForCurrentUser",
      op: "getUnfinishedForCurrentUser" as const,
      reply: { kind: "failure", reason: "http", status: 500, data: null },
    },
    {
      label: "cancel_not_allowed on cancel",
      op: "cancel" as const,
      reply: {
        kind: "failure",
        reason: "cancel_not_allowed",
        status: 403,
        data: null,
      },
    },
    {
      label: "network failure on getById",
      op: "getById" as const,
      reply: { kind: "failure", reason: "network", status: 0, data: null },
    },
  ] satisfies ReadonlyArray<{
    label: string;
    op: "getById" | "getUnfinishedForCurrentUser" | "cancel";
    reply: JobReply;
  }>)(
    "maps superseded $label reply to stale after transport settles",
    async ({ op, reply }) => {
      const ticket = await initJobTestSession();
      const gate = makeDeferred<JobReply>();
      vi.spyOn(JobTransport, "execute").mockReturnValueOnce(gate.promise);

      const pending = runBackgroundJobOp({ op, ticket });
      JobSession.observe("SIGNED_IN", USER_B_ID);
      gate.resolve(reply);

      expect(await expectClientErrorKind(pending)).toBe("stale");
    },
  );

  it(
    "maps superseded JobWakeError(503) to stale after transport rejects",
    async () => {
      const ticket = await initJobTestSession();
      let rejectWake!: (error: unknown) => void;
      const wakePromise = new Promise<null>((_resolve, reject) => {
        rejectWake = reject;
      });
      vi.spyOn(JobTransport, "wake").mockReturnValueOnce(wakePromise);

      const pending = forJobSession(ticket).wake();
      JobSession.observe("SIGNED_IN", USER_B_ID);
      rejectWake(new JobWakeError(503));

      expect(await expectClientErrorKind(pending)).toBe("stale");
    },
  );

  it(
    "reads desktop IPC rows and maps desktop session drop to unavailable",
    async () => {
      const row = createBackgroundJobFixture();
      const unavailableReply: JobReply = {
        kind: "failure",
        reason: "session",
        status: 0,
        data: null,
      };
      const ipc = vi
        .fn<() => Promise<JobReply>>()
        .mockResolvedValueOnce({ kind: "rows", rows: [row] })
        .mockResolvedValueOnce(unavailableReply);
      const deskTicket = await initJobTestSession({ callIpcExecute: ipc });
      const scoped = forJobSession(deskTicket);

      expect(await scoped.getById({ jobId: JOB_1_ID })).toEqual(
        BackgroundJobParsers.fromDBReadToModelRead(row),
      );
      expect(
        await expectClientErrorKind(scoped.getById({ jobId: JOB_1_ID })),
      ).toBe("unavailable");
    },
  );
});
