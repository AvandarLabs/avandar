/*
 * Unit tests for `BackgroundJobClient`, `forJobSession`, and
 * `BackgroundJobKeys` across web and desktop fencing boundaries.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import {
  JobTransport,
  JobWakeError,
  SessionExpiredError,
} from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import {
  BackgroundJobClient,
  BackgroundJobClientError,
  forJobSession,
} from "./BackgroundJobClient";
import {
  BACKGROUND_JOB_QUERY_META,
  BackgroundJobKeys,
} from "./BackgroundJobKeys";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { Platform } from "$/platform/types/Platform.types";
import type {
  JobScope,
  JobTicket,
} from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { Session } from "@supabase/supabase-js";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "55555555-5555-4555-8555-555555555555";
const JOB_1 = "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id;
const JOB_2 = "66666666-6666-4666-8666-666666666666" as BackgroundJob.Id;
const MISSING = "77777777-7777-4777-8777-777777777777" as BackgroundJob.Id;
const ID_1 = { jobId: JOB_1 };
const SECRET = "synthetic-private-job-secret-8472";
const TS = "2026-12-20T10:00:05+00:00";
const EXP = 9_999_999_999_000;
const OPS = [
  "getById",
  "getUnfinishedForCurrentUser",
  "cancel",
  "wake",
] as const;
type OpName = (typeof OPS)[number];
const WEB_SESSION: Session = {
  access_token: "tok-a",
  refresh_token: "ref-a",
  expires_in: 3600,
  expires_at: 9_999_999_999,
  token_type: "bearer",
  user: {
    id: USER_A,
    app_metadata: {},
    user_metadata: {},
    aud: "",
    created_at: "",
  },
};

function _deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function _ticket(): JobTicket {
  const snap = JobSession.getSnapshot();
  return Object.freeze({ scope: snap.scope!, revision: snap.revision });
}

function _err(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((caught: unknown) => {
    return caught;
  });
}

async function _kindOf(promise: Promise<unknown>): Promise<string> {
  const caught = await _err(promise);
  expect(caught).toBeInstanceOf(BackgroundJobClientError);
  expect(String(caught)).not.toContain(SECRET);
  return (caught as BackgroundJobClientError).kind;
}

function _runOp(options: {
  op: OpName;
  ticket?: JobTicket;
  signal?: AbortSignal;
}): Promise<unknown> {
  const api =
    options.ticket === undefined
      ? BackgroundJobClient
      : forJobSession(options.ticket, options.signal);
  return options.op === "getById"
    ? api.getById(ID_1)
    : options.op === "getUnfinishedForCurrentUser"
      ? api.getUnfinishedForCurrentUser()
      : options.op === "cancel"
        ? api.cancel(ID_1)
        : api.wake();
}

async function _initSession(options: {
  fetchImpl?: typeof fetch;
  callIpcExecute?: () => Promise<JobReply>;
  isOnline?: () => boolean;
}): Promise<JobTicket> {
  const isDesk = options.callIpcExecute !== undefined;
  const ok = vi.fn().mockReturnValue(true);
  const desk = vi.fn().mockReturnValue(isDesk);
  const shared = {
    isOnline: options.isOnline ?? ok,
    isDesktop: desk,
    isDesktopHost: desk,
    isIpcBridgeAvailable: ok,
    waitForPlatform: vi.fn().mockResolvedValue(isDesk ? "desktop" : "web"),
  };
  const owner = { userId: USER_A, generation: 2 };
  const webRead = vi
    .fn()
    .mockResolvedValue({ kind: "session", userId: USER_A, expiresAt: EXP });
  const deskRes = { kind: "session", owner, mode: "online", expiresAt: EXP };
  JobSession.__configureForTests({
    ...shared,
    readWebSession: webRead,
    refreshWebSession: webRead,
    callDesktopSession: vi.fn().mockResolvedValue(deskRes),
  });
  const auth = { data: { session: WEB_SESSION }, error: null };
  JobTransport.__configureForTests({
    ...shared,
    getWebSession: vi.fn().mockResolvedValue(auth),
    refreshForJobs: vi.fn().mockResolvedValue(undefined),
    getSupabaseUrl: vi.fn().mockReturnValue("https://api.example.test"),
    getSupabaseAnonKey: vi.fn().mockReturnValue("test-anon-key"),
    fetchImpl: options.fetchImpl ?? vi.fn<typeof fetch>(),
    callIpcExecute: options.callIpcExecute,
  });
  JobSession.observe("SIGNED_IN", USER_A);
  await JobSession.recheck();
  return _ticket();
}

describe("BackgroundJobClient reads, mutations, fencing, and keys", () => {
  beforeEach(() => {
    JobSession.__resetForTests();
    JobTransport.__resetForTests();
  });
  afterEach(() => {
    JobSession.__resetForTests();
    JobTransport.__resetForTests();
    vi.restoreAllMocks();
  });

  it("parses rows, paginates lists, and guards signed-out reads", async () => {
    const fix = createBackgroundJobFixture;
    const parse = BackgroundJobParsers.fromDBReadToModelRead;
    const run = fix({ status: "running", started_at: TS, heartbeat_at: TS });
    const result = { foundCount: 2, stoppedReason: "allowance_reached" };
    const terminal = fix({ status: "succeeded", dataset_id: null, result });
    const viewer = fix({ created_by: USER_B });
    const oldest = fix({ id: JOB_1, created_at: "2026-12-20T10:00:00+00:00" });
    const newest = fix({ id: JOB_2, status: "running", created_at: TS });
    const fetchImpl = vi.fn<typeof fetch>();
    const p1 = [[fix()], [run], [terminal], [viewer]];
    [...p1, [], [oldest], [newest], []].forEach((rows) => {
      fetchImpl.mockResolvedValueOnce(Response.json(rows));
    });
    const ticket = await _initSession({ fetchImpl });
    const api = BackgroundJobClient;
    const first = await api.getById(ID_1);
    expect(first).toMatchObject({ id: JOB_1, heartbeatAt: undefined });
    expect(await api.getById(ID_1)).toEqual(parse(run));
    expect(await api.getById(ID_1)).toEqual(parse(terminal));
    expect(await api.getById(ID_1)).toEqual(parse(viewer));
    expect(await api.getById({ jobId: MISSING })).toBeUndefined();
    const list = await api.getUnfinishedForCurrentUser();
    expect(list).toEqual([parse(oldest), parse(newest)]);
    const signedOutSends = vi.fn<typeof fetch>();
    JobTransport.__configureForTests({ fetchImpl: signedOutSends });
    JobSession.observe("SIGNED_OUT", undefined);
    expect(await api.getUnfinishedForCurrentUser()).toEqual([]);
    const stale = forJobSession(ticket).getUnfinishedForCurrentUser();
    expect(await _kindOf(stale)).toBe("stale");
    expect(await _kindOf(api.getById(ID_1))).toBe("unavailable");
    JobSession.beginTransition();
    const trans = api.getUnfinishedForCurrentUser();
    expect(await _kindOf(trans)).toBe("unavailable");
    expect(signedOutSends).toHaveLength(0);
  });

  it("rejects refusals, bad rows, parser errors, and hints", async () => {
    const fix = createBackgroundJobFixture;
    const spies = (["error", "warn", "log"] as const).map((level) => {
      return vi.spyOn(console, level).mockImplementation(() => {});
    });
    const fetchImpl = vi.fn<typeof fetch>();
    const res = (status: number) => {
      return new Response(SECRET, { status });
    };
    const hint = (value: string, status: number) => {
      return Response.json({ hint: value, message: SECRET }, { status });
    };
    const paused = Response.json([fix({ status: "paused" as "queued" })]);
    const foreign = Response.json([fix({ created_by: USER_B })]);
    const r1 = [res(403), res(404), paused, foreign, res(401)];
    const r2 = [
      Response.json([fix()]),
      new Response(null, { status: 204 }),
      hint("cancel_not_allowed", 403),
      hint(`unknown_${SECRET}`, 400),
      new Response(null, { status: 204 }),
      res(503),
      res(401),
    ];
    [...r1, ...r2].forEach((entry) => {
      fetchImpl.mockResolvedValueOnce(entry);
    });
    await _initSession({ fetchImpl });
    const api = BackgroundJobClient;
    expect(await _kindOf(api.getById(ID_1))).toBe("forbidden");
    expect(await _kindOf(api.getById(ID_1))).toBe("transient");
    expect(await _kindOf(api.getById(ID_1))).toBe("transient");
    expect(await _kindOf(api.getUnfinishedForCurrentUser())).toBe("transient");
    const bad = { jobId: "bad" as BackgroundJob.Id };
    expect(await _kindOf(api.getById(bad))).toBe("transient");
    expect(await _err(api.getById(ID_1))).toBeInstanceOf(SessionExpiredError);
    await _initSession({ fetchImpl });
    vi.spyOn(BackgroundJobParsers, "fromDBReadToModelRead")
      .mockImplementationOnce(() => {
        throw new Error(SECRET);
      });
    expect(await _kindOf(api.getById(ID_1))).toBe("transient");
    await expect(api.cancel(ID_1)).resolves.toBeUndefined();
    expect(await _kindOf(api.cancel(ID_1))).toBe("cancel_not_allowed");
    expect(await _kindOf(api.cancel(ID_1))).toBe("transient");
    await expect(api.wake()).resolves.toBeUndefined();
    const wake503 = await _err(api.wake());
    expect(wake503).toBeInstanceOf(JobWakeError);
    expect(wake503).toMatchObject({ status: 503 });
    expect(String(wake503)).not.toContain(SECRET);
    expect(await _err(api.wake())).toBeInstanceOf(SessionExpiredError);
    spies.forEach((spy) => {
      expect(spy).not.toHaveBeenCalled();
    });
  });

  it.each(OPS)("rejects %s on mid-flight session/platform/mode", async (op) => {
    const onlineFn = vi.fn().mockReturnValue(true);
    const desktopFn = vi.fn().mockReturnValue(false);
    const platformGate = _deferred<Platform>();
    const fetchGate = _deferred<Response>();
    const fetchImpl = vi.fn<typeof fetch>().mockReturnValue(fetchGate.promise);
    await _initSession({ fetchImpl });
    JobTransport.__configureForTests({
      isOnline: onlineFn,
      isDesktopHost: desktopFn,
      waitForPlatform: vi.fn().mockReturnValue(platformGate.promise),
      fetchImpl,
    });
    const pendingPlatform = _runOp({ op });
    desktopFn.mockReturnValue(true);
    platformGate.resolve("desktop");
    expect(await _kindOf(pendingPlatform)).toBe("stale");
    desktopFn.mockReturnValue(false);
    await _initSession({ fetchImpl });
    const pendingFetch = _runOp({ op });
    await vi.waitFor(() => {
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });
    JobSession.observe("SIGNED_IN", USER_B);
    const isVoid = op === "wake" || op === "cancel";
    fetchGate.resolve(
      isVoid ? new Response(null, { status: 204 }) : Response.json([]),
    );
    expect(await _kindOf(pendingFetch)).toBe("stale");
    const ticket = await _initSession({ fetchImpl, isOnline: onlineFn });
    const aborted = new AbortController();
    aborted.abort();
    const abortErr = await _err(_runOp({ op, ticket, signal: aborted.signal }));
    const expectedAbort = op === "wake" ? { status: 0 } : { kind: "transient" };
    expect(abortErr).toMatchObject(expectedAbort);
    onlineFn.mockReturnValue(false);
    const modeErr = await _err(_runOp({ op, ticket }));
    expect(modeErr).toMatchObject({ kind: "unavailable" });
    expect(modeErr).not.toMatchObject({ status: 503 });
  });

  it("handles desktop IPC, hides wrappers, and isolates keys", async () => {
    const row = createBackgroundJobFixture();
    const fail: JobReply = {
      kind: "failure",
      reason: "session",
      status: 0,
      data: null,
    };
    const ipc = vi
      .fn<() => Promise<JobReply>>()
      .mockResolvedValueOnce({ kind: "rows", rows: [row] })
      .mockResolvedValueOnce(fail);
    const deskTicket = await _initSession({ callIpcExecute: ipc });
    const scoped = forJobSession(deskTicket);
    const parsed = BackgroundJobParsers.fromDBReadToModelRead(row);
    expect(await scoped.getById(ID_1)).toEqual(parsed);
    expect(await _kindOf(scoped.getById(ID_1))).toBe("unavailable");
    expect(BackgroundJobClient.getClientName()).toBe("BackgroundJobClient");
    expect(Object.keys(BackgroundJobClient).sort().join(",")).toBe(
      "cancel,getById,getClientName,getUnfinishedForCurrentUser,wake",
    );
    const before = await _initSession({});
    JobSession.suspend(before);
    await JobSession.recheck();
    const after = _ticket();
    JobSession.observe("SIGNED_OUT", undefined);
    const nextGen = await _initSession({});
    const scopeA = before.scope;
    const keys = BackgroundJobKeys;
    const keyA = keys.byId(scopeA, JOB_1);
    const leaky = { ...scopeA, token: SECRET, email: "a@b", revision: 9 };
    const keyL = keys.byId(leaky as JobScope, JOB_1);
    const name = "BackgroundJobClient";
    expect(after.revision).not.toBe(before.revision);
    expect(keyA).not.toEqual(keys.byId(nextGen.scope, JOB_1));
    expect(keyA).not.toEqual(keys.byId(deskTicket.scope, JOB_1));
    expect(keys.byId(after.scope, JOB_1)).toEqual(keyA);
    expect(keys.scope(scopeA)).toEqual([name, scopeA]);
    const listKey = keys.unfinished(scopeA);
    expect(listKey).toEqual([name, scopeA, "getUnfinishedForCurrentUser"]);
    expect([keyL, Object.isFrozen(keyA)]).toEqual([keyA, true]);
    expect(BACKGROUND_JOB_QUERY_META).toEqual({ persist: false });
    expect(JSON.stringify(keyL)).not.toContain(SECRET);
  });
});
