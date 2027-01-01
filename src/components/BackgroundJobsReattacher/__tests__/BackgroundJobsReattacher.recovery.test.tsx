/**
 * Suspension, failed refresh preservation, coalesced reconnect, empty RLS
 * settlement, bounded 30 s retry after transient list failure, and missing/lost
 * desktop bridge recovery tests for `BackgroundJobsReattacher`.
 */
import { QueryClient } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$/db/supabase/AvaSupabase", () => {
  const fail = vi.fn(() => {
    throw new Error("Unexpected Supabase read");
  });
  return {
    AvaSupabase: {
      db: () => {
        return { from: fail, rpc: fail };
      },
    },
  };
});

import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobsDiscoveryHelpers } from "@/components/BackgroundJobsReattacher/BackgroundJobsDiscoveryHelpers";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act } from "@/test-utils";
import {
  advanceTimers,
  configureWebDiscoveryTransport,
  createReattacherContext,
  FIRST_JOB_ID,
  makeDeferred,
  makeRow,
  resetReattacherSingletons,
  SECOND_JOB_ID,
  USER_A_ID,
} from "./BackgroundJobsReattacher.fixtures";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";

describe("BackgroundJobsReattacher recovery and retry", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    resetReattacherSingletons();
  });

  afterEach(() => {
    resetReattacherSingletons();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("disables controls while suspended, preserves confirmed rows across failed refresh, coalesces reconnect to one list, and re-reads omitted runs", async () => {
    const row1 = makeRow({ id: FIRST_JOB_ID, status: "running" });
    const row2 = makeRow({ id: SECOND_JOB_ID, status: "running" });
    const detailRow1 = makeRow({
      id: FIRST_JOB_ID,
      progress_current: 3,
      progress_total: 10,
    });
    const detailRow2 = makeRow({
      id: SECOND_JOB_ID,
      progress_current: 5,
      progress_total: 10,
    });
    let listReply: JobReply = { kind: "rows", rows: [row1, row2] };
    let firstDetail: JobReply = { kind: "rows", rows: [detailRow1] };
    let secondDetail: JobReply = { kind: "rows", rows: [detailRow2] };
    const ctx = createReattacherContext({
      initialUnfinished: () => {
        return listReply;
      },
      initialById: ({ jobId }) => {
        return jobId === FIRST_JOB_ID ? firstDetail : secondDetail;
      },
    });

    const rendered = render(<ctx.ShellTree />);
    const scopeA = await ctx.activateUser({ userId: USER_A_ID });
    expect(ctx.counts.unfinished).toBe(1);
    expect(
      screen.getAllByRole("button", { name: "Cancel Finding locations" }),
    ).toHaveLength(2);

    // Suspend via offline event.
    act(() => {
      ctx.state.online = false;
      ctx.eventTarget.dispatchEvent(new Event("offline"));
    });
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(
      screen.queryAllByRole("button", { name: "Cancel Finding locations" }),
    ).toHaveLength(0);
    expect(screen.getAllByText("Finding locations")).toHaveLength(2);

    // Failed refresh while suspended preserves same-owner confirmed rows.
    ctx.state.online = true;
    ctx.state.sessionMode = "offline-cached";
    await act(async () => {
      ctx.eventTarget.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(ctx.counts.unfinished).toBe(1);
    expect(screen.getAllByText("Finding locations")).toHaveLength(2);

    // Reconnect succeeds while creator list is now empty; first finished,
    // second lost RLS visibility. Repeated online/auth events emit 1 list.
    listReply = { kind: "rows", rows: [] };
    const doneRow = makeRow({
      id: FIRST_JOB_ID,
      status: "succeeded",
      result: { foundCount: 10, notFoundCount: 0 },
    });
    firstDetail = { kind: "rows", rows: [doneRow] };
    secondDetail = { kind: "rows", rows: [] };
    ctx.state.sessionMode = "online";
    const listsBeforeReconnect = ctx.counts.unfinished;
    await act(async () => {
      ctx.eventTarget.dispatchEvent(new Event("online"));
      ctx.eventTarget.dispatchEvent(new Event("online"));
      JobSession.observe("TOKEN_REFRESHED", USER_A_ID);
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(ctx.counts.unfinished - listsBeforeReconnect).toBe(1);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    expect(screen.getByText("Found 10 of 10 locations")).toBeInTheDocument();
    expect(screen.getAllByText("Finding locations")).toHaveLength(1);
    expect(ctx.onError).not.toHaveBeenCalled();
    rendered.unmount();
  });

  it("retries a failed initial list once after 30 s while ready and stops retrying after success", async () => {
    let attempts = 0;
    const ctx = createReattacherContext({
      initialUnfinished: () => {
        attempts += 1;
        if (attempts === 1) {
          return { kind: "failure", reason: "http", status: 500, data: null };
        }
        return {
          kind: "rows",
          rows: [makeRow({ id: FIRST_JOB_ID, status: "running" })],
        };
      },
    });

    const rendered = render(<ctx.ShellTree />);
    const scopeA = await ctx.activateUser({ userId: USER_A_ID });
    expect(ctx.counts.unfinished).toBe(1);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);

    await advanceTimers(29_999);
    expect(ctx.counts.unfinished).toBe(1);

    await advanceTimers(1);
    expect(ctx.counts.unfinished).toBe(2);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([
      FIRST_JOB_ID,
    ]);
    expect(screen.getByText("Finding locations")).toBeInTheDocument();

    await advanceTimers(90_000);
    expect(ctx.counts.unfinished).toBe(2);
    expect(ctx.onError).not.toHaveBeenCalled();
    rendered.unmount();
  });

  it("waits when the desktop bridge is missing and recovers after bridge availability or mid-session IPC loss", async () => {
    const ctx = createReattacherContext({
      ipcAvailable: false,
      initialUnfinished: () => {
        return {
          kind: "rows",
          rows: [makeRow({ id: FIRST_JOB_ID, status: "running" })],
        };
      },
    });

    const rendered = render(<ctx.ShellTree />);
    ctx.state.userId = USER_A_ID;
    await act(async () => {
      JobSession.observe("SIGNED_IN", USER_A_ID);
      await JobSession.recheck();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(ctx.counts.unfinished).toBe(0);

    // Bridge becomes available -> session verifies ready -> list runs once.
    ctx.state.ipcAvailable = true;
    await act(async () => {
      await JobSession.recheck();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(ctx.counts.unfinished).toBe(1);
    expect(screen.getByText("Finding locations")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cancel Finding locations" }),
    ).toBeInTheDocument();

    // IPC bridge disappears mid-session -> suspends and disables controls.
    ctx.state.ipcAvailable = false;
    await advanceTimers(2_000);
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(
      screen.queryByRole("button", { name: "Cancel Finding locations" }),
    ).toBeNull();
    expect(screen.getByText("Finding locations")).toBeInTheDocument();

    // IPC recovers -> fresh list and detail read restore active controls.
    ctx.state.ipcAvailable = true;
    await act(async () => {
      await JobSession.recheck();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(ctx.counts.unfinished).toBe(2);
    expect(
      screen.getByRole("button", { name: "Cancel Finding locations" }),
    ).toBeInTheDocument();
    expect(ctx.onError).not.toHaveBeenCalled();
    rendered.unmount();
  });

  it("does not let a detached older revision cancel a newer revision's active discovery request on the same scope", async () => {
    const rev1Gate = makeDeferred<Response>();
    const rev3Gate = makeDeferred<Response>();
    const page1Signals: Array<AbortSignal | undefined> = [];
    const jsonHeaders = { "content-type": "application/json" };
    configureWebDiscoveryTransport({
      userId: USER_A_ID,
      onFetch: (input, signal) => {
        const url = String(input);
        if (url.includes("or=")) {
          return Promise.resolve(
            new Response("[]", { status: 200, headers: jsonHeaders }),
          );
        }
        page1Signals.push(signal);
        return page1Signals.length === 1 ? rev1Gate.promise : rev3Gate.promise;
      },
    });

    await act(async () => {
      JobSession.observe("SIGNED_IN", USER_A_ID);
      await JobSession.recheck();
    });
    const snap1 = JobSession.getSnapshot();
    const scopeA = snap1.scope!;
    const queryClient = new QueryClient();
    const detachRev1 = BackgroundJobsDiscoveryHelpers.attach({
      queryClient,
      ticket: { scope: scopeA, revision: snap1.revision },
    });
    await advanceTimers(0);
    expect(page1Signals).toHaveLength(1);
    expect(page1Signals[0]?.aborted).toBe(false);

    // Advance rev 1 -> suspended (rev 2) -> ready (rev 3) before rev 1 cleanup
    // runs, then detach rev 1 and attach rev 3 in the same synchronous turn.
    await act(async () => {
      JobSession.suspend({ scope: scopeA, revision: snap1.revision });
      await JobSession.recheck();
    });
    const snap3 = JobSession.getSnapshot();
    detachRev1();
    const detachRev3 = BackgroundJobsDiscoveryHelpers.attach({
      queryClient,
      ticket: { scope: scopeA, revision: snap3.revision },
    });
    await advanceTimers(0);

    expect(page1Signals).toHaveLength(2);
    expect(page1Signals[0]?.aborted).toBe(true);
    expect(page1Signals[1]?.aborted).toBe(false);

    await act(async () => {
      const body = JSON.stringify([
        makeRow({ id: FIRST_JOB_ID, status: "running" }),
      ]);
      rev3Gate.resolve(
        new Response(body, { status: 200, headers: jsonHeaders }),
      );
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([
      FIRST_JOB_ID,
    ]);
    detachRev3();
  });

  it("keeps cancel absent and beginCancel blocked after recovery until post-recovery getById resolves", async () => {
    const recoveryRead = makeDeferred<JobReply>();
    let byIdCalls = 0;
    const runningRow = makeRow({ id: FIRST_JOB_ID, status: "running" });
    const ctx = createReattacherContext({
      initialUnfinished: () => {
        return { kind: "rows", rows: [runningRow] };
      },
      initialById: () => {
        byIdCalls += 1;
        return byIdCalls === 2
          ? recoveryRead.promise
          : { kind: "rows", rows: [runningRow] };
      },
    });
    const rendered = render(<ctx.ShellTree />);
    const scopeA = await ctx.activateUser({ userId: USER_A_ID });
    const cancelQuery = { name: "Cancel Finding locations" };
    expect(screen.getByRole("button", cancelQuery)).toBeInTheDocument();

    act(() => {
      ctx.state.online = false;
      ctx.eventTarget.dispatchEvent(new Event("offline"));
    });
    expect(screen.queryByRole("button", cancelQuery)).toBeNull();

    ctx.state.online = true;
    await act(async () => {
      ctx.eventTarget.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(byIdCalls).toBe(2);
    expect(screen.queryByRole("button", cancelQuery)).toBeNull();
    expect(
      WatchedBackgroundJobsStore.beginCancel(scopeA, FIRST_JOB_ID),
    ).toBeUndefined();

    await act(async () => {
      recoveryRead.resolve({ kind: "rows", rows: [runningRow] });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByRole("button", cancelQuery)).toBeInTheDocument();
    expect(ctx.onError).not.toHaveBeenCalled();
    rendered.unmount();
  });
});
