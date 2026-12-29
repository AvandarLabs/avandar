/**
 * Cold load, StrictMode replay, view-abandonment handover, new-tab reload,
 * non-persistence dehydration, late-list retirement fencing, and explicit
 * viewer-watch survival tests for `BackgroundJobsReattacher`.
 */
import { dehydrate } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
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

import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { useBackgroundJob } from "@/hooks/jobs/useBackgroundJob/useBackgroundJob";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act } from "@/test-utils";
import {
  advanceTimers,
  createReattacherContext,
  FIRST_JOB_ID,
  makeDeferred,
  makeRow,
  resetReattacherSingletons,
  SECOND_JOB_ID,
  THIRD_JOB_ID,
  USER_A_ID,
  USER_B_ID,
  VIEWER_JOB_ID,
} from "./BackgroundJobsReattacher.fixtures";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { ReactElement } from "react";

type Props = Readonly<{ jobIds: readonly BackgroundJob.Id[] }>;

function ViewWatcher({ jobIds }: Props): ReactElement {
  const first = useBackgroundJob(jobIds[0]);
  const second = useBackgroundJob(jobIds[1]);
  return (
    <span data-testid="view-active">
      {`${String(first.isActive)}:${String(second.isActive)}`}
    </span>
  );
}

describe("BackgroundJobsReattacher reattachment and fencing", () => {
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

  it("defers discovery until ready, coalesces StrictMode replay, keeps polling after view closes, and excludes job queries from dehydration", async () => {
    const firstDetailGate = makeDeferred<JobReply>();
    let releaseDetails = false;
    const ctx = createReattacherContext({
      strict: true,
      initialUnfinished: () => {
        return {
          kind: "rows",
          rows: [
            makeRow({ id: FIRST_JOB_ID, status: "queued" }),
            makeRow({ id: SECOND_JOB_ID, status: "running" }),
          ],
        };
      },
      initialById: ({ jobId }) => {
        if (!releaseDetails && jobId === FIRST_JOB_ID) {
          return firstDetailGate.promise;
        }
        return { kind: "rows", rows: [makeRow({ id: jobId })] };
      },
    });

    const rendered = render(<ctx.ShellTree />);
    expect(ctx.counts.unfinished).toBe(0);

    const scopeA = await ctx.activateUser({ userId: USER_A_ID });
    expect(ctx.counts.unfinished).toBe(1);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([
      FIRST_JOB_ID,
      SECOND_JOB_ID,
    ]);
    // Stale list data must never seed the panel or send a wake before getById.
    expect(ctx.counts.wake).toBe(0);
    expect(screen.queryByText("Waiting to start…")).toBeNull();

    releaseDetails = true;
    await act(async () => {
      firstDetailGate.resolve({
        kind: "rows",
        rows: [makeRow({ id: FIRST_JOB_ID })],
      });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect([
      ctx.counts.byId.get(FIRST_JOB_ID),
      ctx.counts.byId.get(SECOND_JOB_ID),
    ]).toEqual([1, 1]);

    // Mount the view after sign-in so it binds to scopeA without duplicate
    // reads, then close it; shell watchers keep polling on the 2 s cadence.
    rendered.rerender(
      <ctx.ShellTree>
        <ViewWatcher jobIds={[FIRST_JOB_ID, SECOND_JOB_ID]} />
      </ctx.ShellTree>,
    );
    await advanceTimers(0);
    expect(screen.getByTestId("view-active").textContent).toBe("true:true");
    expect([
      ctx.counts.byId.get(FIRST_JOB_ID),
      ctx.counts.byId.get(SECOND_JOB_ID),
    ]).toEqual([1, 1]);

    rendered.rerender(<ctx.ShellTree />);
    await advanceTimers(2_000);
    expect([
      ctx.counts.byId.get(FIRST_JOB_ID),
      ctx.counts.byId.get(SECOND_JOB_ID),
    ]).toEqual([2, 2]);

    // No list polling interval after success.
    await advanceTimers(60_000);
    expect(ctx.counts.unfinished).toBe(1);

    // Neither list nor detail queries may dehydrate to disk.
    const dehydrated = dehydrate(ctx.queryClient, {
      shouldDehydrateQuery: (query) => {
        return (
          query.meta?.persist !== false && query.state.status === "success"
        );
      },
    });
    const dehydratedJobQueries = dehydrated.queries.filter((query) => {
      return query.queryKey[0] === BackgroundJobKeys.scope(scopeA)[0];
    });
    expect(dehydratedJobQueries).toEqual([]);
    expect(ctx.onError).not.toHaveBeenCalled();
    rendered.unmount();
  });

  it("reattaches unfinished runs on cold reload in a new tab and coalesces StrictMode mount when already ready", async () => {
    const readyListGate = makeDeferred<JobReply>();
    const halfRow = makeRow({
      id: FIRST_JOB_ID,
      progress_current: 4,
      progress_total: 8,
    });
    const ctx = createReattacherContext({
      strict: true,
      initialUnfinished: () => {
        return readyListGate.promise;
      },
      initialById: () => {
        return { kind: "rows", rows: [halfRow] };
      },
    });

    await ctx.activateUser({ userId: USER_A_ID });
    const rendered = render(<ctx.ShellTree />);
    await advanceTimers(0);
    expect(ctx.counts.unfinished).toBe(1);
    expect(ctx.signals.unfinished[0]?.aborted).toBe(false);

    await act(async () => {
      readyListGate.resolve({ kind: "rows", rows: [halfRow] });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText("Finding locations")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "50",
    );
    expect(ctx.counts.unfinished).toBe(1);
    expect(ctx.onError).not.toHaveBeenCalled();
    rendered.unmount();
  });

  it("rejects older deferred list entries for runs that already settled, disappeared, or were terminally dismissed", async () => {
    const deferredList = makeDeferred<JobReply>();
    let firstDetail: JobReply = {
      kind: "rows",
      rows: [makeRow({ id: FIRST_JOB_ID, progress_current: 1 })],
    };
    let thirdDetail: JobReply = {
      kind: "rows",
      rows: [makeRow({ id: THIRD_JOB_ID, progress_current: 2 })],
    };
    const ctx = createReattacherContext({
      initialUnfinished: () => {
        return deferredList.promise;
      },
      initialById: ({ jobId }) => {
        if (jobId === FIRST_JOB_ID) {
          return firstDetail;
        }
        if (jobId === THIRD_JOB_ID) {
          return thirdDetail;
        }
        return { kind: "rows", rows: [makeRow({ id: jobId })] };
      },
    });

    const rendered = render(<ctx.ShellTree />);
    const scopeA = await ctx.activateUser({ userId: USER_A_ID });
    rendered.rerender(
      <ctx.ShellTree>
        <ViewWatcher jobIds={[FIRST_JOB_ID, THIRD_JOB_ID]} />
      </ctx.ShellTree>,
    );
    await advanceTimers(0);
    expect(screen.getAllByText("Finding locations")).toHaveLength(2);

    // First settles and is dismissed; third disappears (empty RLS) and retires.
    firstDetail = {
      kind: "rows",
      rows: [
        makeRow({
          id: FIRST_JOB_ID,
          status: "succeeded",
          result: { foundCount: 5, notFoundCount: 0 },
        }),
      ],
    };
    thirdDetail = { kind: "rows", rows: [] };
    await advanceTimers(2_000);
    expect(screen.getByText("Found 5 of 5 locations")).toBeInTheDocument();
    expect(
      WatchedBackgroundJobsStore.getMirrorState(scopeA, THIRD_JOB_ID).retired,
    ).toBe(true);
    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss Finding locations" }),
    );
    expect(screen.queryByText("Finding locations")).toBeNull();

    // Deferred list resolves with settled first, retired third, and new second.
    await act(async () => {
      deferredList.resolve({
        kind: "rows",
        rows: [
          makeRow({ id: FIRST_JOB_ID, status: "running" }),
          makeRow({ id: THIRD_JOB_ID, status: "running" }),
          makeRow({ id: SECOND_JOB_ID, status: "running" }),
        ],
      });
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([
      SECOND_JOB_ID,
    ]);
    expect(
      WatchedBackgroundJobsStore.get(scopeA, THIRD_JOB_ID),
    ).toBeUndefined();
    expect(screen.queryByText("Found 5 of 5 locations")).toBeNull();
    expect(screen.getAllByText("Finding locations")).toHaveLength(1);
    expect(ctx.onError).not.toHaveBeenCalled();
    rendered.unmount();
  });

  it("keeps explicit viewer watches alive across creator-only list omissions until a fresh detail read settles or retires them", async () => {
    const viewerRow = makeRow({
      id: VIEWER_JOB_ID,
      created_by: USER_B_ID,
      status: "running",
    });
    let viewerReply: JobReply = { kind: "rows", rows: [viewerRow] };
    const ctx = createReattacherContext({
      initialUnfinished: () => {
        return { kind: "rows", rows: [] };
      },
      initialById: ({ jobId }) => {
        return jobId === VIEWER_JOB_ID
          ? viewerReply
          : { kind: "rows", rows: [] };
      },
    });

    const rendered = render(<ctx.ShellTree />);
    const scopeA = await ctx.activateUser({ userId: USER_A_ID });
    rendered.rerender(
      <ctx.ShellTree>
        <ViewWatcher jobIds={[VIEWER_JOB_ID]} />
      </ctx.ShellTree>,
    );
    await advanceTimers(0);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([
      VIEWER_JOB_ID,
    ]);

    // Close the view; handover confirms active, then 2 s poll continues.
    rendered.rerender(<ctx.ShellTree />);
    await advanceTimers(0);
    expect(ctx.counts.byId.get(VIEWER_JOB_ID)).toBe(2);
    await advanceTimers(2_000);
    expect(ctx.counts.byId.get(VIEWER_JOB_ID)).toBe(3);

    // Suspend and reconnect with empty creator list; viewer watch survives.
    act(() => {
      ctx.state.online = false;
      ctx.eventTarget.dispatchEvent(new Event("offline"));
    });
    ctx.state.online = true;
    await act(async () => {
      ctx.eventTarget.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(ctx.counts.unfinished).toBe(2);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([
      VIEWER_JOB_ID,
    ]);
    expect(ctx.counts.byId.get(VIEWER_JOB_ID)).toBe(4);

    // Access disappears on fresh detail read -> watch retires cleanly.
    viewerReply = { kind: "failure", reason: "http", status: 403, data: null };
    await advanceTimers(2_000);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    expect(screen.queryByText("Finding locations")).toBeNull();
    expect(ctx.onError).not.toHaveBeenCalled();
    rendered.unmount();
  });
});
