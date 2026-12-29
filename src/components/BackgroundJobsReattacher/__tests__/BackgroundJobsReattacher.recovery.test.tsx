/**
 * Suspension, failed refresh preservation, coalesced reconnect, empty RLS
 * settlement, bounded 30 s retry after transient list failure, and missing/lost
 * desktop bridge recovery tests for `BackgroundJobsReattacher`.
 */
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
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act } from "@/test-utils";
import {
  advanceTimers,
  createReattacherContext,
  FIRST_JOB_ID,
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
    let listReply: JobReply = {
      kind: "rows",
      rows: [
        makeRow({ id: FIRST_JOB_ID, status: "running" }),
        makeRow({ id: SECOND_JOB_ID, status: "running" }),
      ],
    };
    let firstDetail: JobReply = {
      kind: "rows",
      rows: [
        makeRow({
          id: FIRST_JOB_ID,
          progress_current: 3,
          progress_total: 10,
        }),
      ],
    };
    let secondDetail: JobReply = {
      kind: "rows",
      rows: [
        makeRow({
          id: SECOND_JOB_ID,
          progress_current: 5,
          progress_total: 10,
        }),
      ],
    };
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
    firstDetail = {
      kind: "rows",
      rows: [
        makeRow({
          id: FIRST_JOB_ID,
          status: "succeeded",
          result: { foundCount: 10, notFoundCount: 0 },
        }),
      ],
    };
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
});
