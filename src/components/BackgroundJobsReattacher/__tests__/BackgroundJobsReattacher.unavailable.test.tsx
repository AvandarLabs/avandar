/**
 * Desktop session `unavailable` suspension and recovery vs true `signedOut`
 * purge tests for `BackgroundJobsReattacher`.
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

import { BackgroundJobContracts } from "$/platform/ipc/contracts/BackgroundJobContracts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act } from "@/test-utils";
import {
  createReattacherContext,
  FIRST_JOB_ID,
  makeRow,
  resetReattacherSingletons,
  USER_A_ID,
} from "./BackgroundJobsReattacher.fixtures";

describe("BackgroundJobsReattacher unavailable desktop session", () => {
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

  it("suspends with confirmed progress on unavailable inspect/recover and purges only on true signedOut", async () => {
    const runningRow = makeRow({
      id: FIRST_JOB_ID,
      status: "running",
      progress_current: 4,
      progress_total: 10,
    });
    const ctx = createReattacherContext({
      initialUnfinished: () => {
        return { kind: "rows", rows: [runningRow] };
      },
      initialById: () => {
        return { kind: "rows", rows: [runningRow] };
      },
    });

    const rendered = render(<ctx.ShellTree />);
    const scopeA = await ctx.activateUser({ userId: USER_A_ID });
    const cancelQuery = { name: "Cancel Finding locations" };
    expect(screen.getByRole("button", cancelQuery)).toBeInTheDocument();
    expect(screen.getByText("Finding locations")).toBeInTheDocument();
    expect(ctx.counts.unfinished).toBe(1);

    // Unavailable inspect suspends, hides cancel, and keeps confirmed row.
    ctx.state.sessionResultOverride = () => {
      return BackgroundJobContracts.session.parseResponse({
        kind: "unavailable",
      });
    };
    await act(async () => {
      await JobSession.recheck();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "suspended",
      scope: scopeA,
    });
    expect(screen.queryByRole("button", cancelQuery)).toBeNull();
    expect(screen.getByText("Finding locations")).toBeInTheDocument();
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([
      FIRST_JOB_ID,
    ]);

    // Unavailable recover keeps suspended progress without purging.
    let recoverStep = 0;
    ctx.state.sessionResultOverride = () => {
      recoverStep += 1;
      if (recoverStep === 1) {
        return {
          kind: "session",
          owner: { userId: USER_A_ID, generation: 1 },
          mode: "offline-cached",
          expiresAt: Date.now() + 60_000,
        };
      }
      return BackgroundJobContracts.session.parseResponse({
        kind: "unavailable",
      });
    };
    await act(async () => {
      await JobSession.recheck();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "suspended",
      scope: scopeA,
    });
    expect(screen.queryByRole("button", cancelQuery)).toBeNull();
    expect(screen.getByText("Finding locations")).toBeInTheDocument();

    // Recovery online restores controls with one list and detail read.
    ctx.state.sessionResultOverride = undefined;
    const listsBefore = ctx.counts.unfinished;
    const detailsBefore = ctx.counts.byId.get(FIRST_JOB_ID) ?? 0;
    await act(async () => {
      await JobSession.recheck();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "ready",
      scope: scopeA,
    });
    expect(ctx.counts.unfinished - listsBefore).toBe(1);
    expect((ctx.counts.byId.get(FIRST_JOB_ID) ?? 0) - detailsBefore).toBe(1);
    expect(screen.getByRole("button", cancelQuery)).toBeInTheDocument();

    // True signedOut purges panel and store.
    ctx.state.sessionResultOverride = () => {
      return { kind: "signedOut" };
    };
    await act(async () => {
      await JobSession.recheck();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(JobSession.getSnapshot().state).toBe("signedOut");
    expect(screen.queryByText("Finding locations")).toBeNull();
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    expect(ctx.onError).not.toHaveBeenCalled();
    rendered.unmount();
  });
});
