/*
 * Unit tests for mid-flight fencing across all four operations, desktop IPC
 * handling, public surface boundaries, and immutable `BackgroundJobKeys`.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import {
  BACKGROUND_JOB_OPS,
  catchRejection,
  expectClientErrorKind,
  initJobTestSession,
  JOB_1_ID,
  makeDeferred,
  PRIVATE_SENTINEL,
  readReadyTicket,
  resetJobTestState,
  runBackgroundJobOp,
  USER_B_ID,
} from "@/clients/jobs/BackgroundJobClient/__tests__/BackgroundJobClient.fixtures";
import {
  BackgroundJobClient,
  forJobSession,
} from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import {
  BACKGROUND_JOB_QUERY_META,
  BackgroundJobKeys,
} from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { Platform } from "$/platform/types/Platform.types";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";

describe("BackgroundJobClient fencing, desktop IPC, and keys", () => {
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
      JobTransport.__configureForTests({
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
      JobTransport.__configureForTests({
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

  it("exposes only the client name and four direct methods publicly", () => {
    expect(BackgroundJobClient.getClientName()).toBe("BackgroundJobClient");
    expect(Object.keys(BackgroundJobClient).sort()).toEqual([
      "cancel",
      "getById",
      "getClientName",
      "getUnfinishedForCurrentUser",
      "wake",
    ]);
  });

  it(
    "keeps key ownership across same-session pause and splits generations",
    async () => {
      const beforePause = await initJobTestSession();
      JobSession.suspend(beforePause);
      await JobSession.recheck();
      const afterPause = readReadyTicket();

      expect(afterPause.revision).not.toBe(beforePause.revision);
      expect(BackgroundJobKeys.byId(afterPause.scope, JOB_1_ID)).toEqual(
        BackgroundJobKeys.byId(beforePause.scope, JOB_1_ID),
      );

      JobSession.observe("SIGNED_OUT", undefined);
      const nextGen = await initJobTestSession();
      expect(BackgroundJobKeys.byId(beforePause.scope, JOB_1_ID)).not.toEqual(
        BackgroundJobKeys.byId(nextGen.scope, JOB_1_ID),
      );
    },
  );

  it(
    "separates web and desktop keys under the scoped client prefix",
    async () => {
    const webTicket = await initJobTestSession();
    const deskTicket = await initJobTestSession({
      callIpcExecute: vi.fn<() => Promise<JobReply>>(),
    });
    const scopeA = webTicket.scope;

    expect(BackgroundJobKeys.scope(scopeA)).toEqual([
      "BackgroundJobClient",
      scopeA,
    ]);
    expect(BackgroundJobKeys.unfinished(scopeA)).toEqual([
      "BackgroundJobClient",
      scopeA,
      "getUnfinishedForCurrentUser",
    ]);
    expect(BackgroundJobKeys.byId(scopeA, JOB_1_ID)).not.toEqual(
      BackgroundJobKeys.byId(deskTicket.scope, JOB_1_ID),
    );
  });

  it(
    "strips non-identity fields, freezes keys, and disables persistence",
    async () => {
      const { scope } = await initJobTestSession();
      const keyA = BackgroundJobKeys.byId(scope, JOB_1_ID);
      const leaky = {
        ...scope,
        token: PRIVATE_SENTINEL,
        email: "user@example.test",
        revision: 9,
      } as JobScope;

      expect(BackgroundJobKeys.byId(leaky, JOB_1_ID)).toEqual(keyA);
      expect(
        JSON.stringify(BackgroundJobKeys.byId(leaky, JOB_1_ID)),
      ).not.toContain(PRIVATE_SENTINEL);
      expect(Object.isFrozen(keyA)).toBe(true);
      expect(BACKGROUND_JOB_QUERY_META).toEqual({ persist: false });
    },
  );
});
