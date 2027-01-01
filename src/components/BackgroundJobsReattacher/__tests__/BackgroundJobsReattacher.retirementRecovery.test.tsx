/**
 * Post-retirement discovery recovery, pre-retirement list fencing, and final
 * settlement/dismissal retention tests for `BackgroundJobsReattacher`.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
  THIRD_JOB_ID,
  USER_A_ID,
} from "./BackgroundJobsReattacher.fixtures";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { ReattacherTestContext } from "./BackgroundJobsReattacher.fixtures";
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

async function _triggerReconnectDiscovery(
  ctx: ReattacherTestContext,
): Promise<void> {
  act(() => {
    ctx.state.online = false;
    ctx.eventTarget.dispatchEvent(new Event("offline"));
  });
  ctx.state.online = true;
  await act(async () => {
    ctx.eventTarget.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
  });
}

describe("BackgroundJobsReattacher retirement recovery", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    resetReattacherSingletons();
  });

  afterEach(() => {
    cleanup();
    resetReattacherSingletons();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("ignores older deferred lists after 403 retirement, recovers on a newer list after one detail read, and keeps dismissed jobs ignored", async () => {
    const olderList = makeDeferred<JobReply>();
    let firstDetail: JobReply = {
      kind: "rows",
      rows: [makeRow({ id: FIRST_JOB_ID, progress_current: 1 })],
    };
    let thirdDetail: () => Promise<JobReply> | JobReply = () => {
      return {
        kind: "rows",
        rows: [makeRow({ id: THIRD_JOB_ID, progress_current: 2 })],
      };
    };
    const ctx = createReattacherContext({
      initialUnfinished: () => {
        return olderList.promise;
      },
      initialById: ({ jobId }) => {
        if (jobId === FIRST_JOB_ID) {
          return firstDetail;
        }
        return thirdDetail();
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

    // FIRST settles and is dismissed; THIRD returns 403 and retires.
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
    thirdDetail = () => {
      return { kind: "failure", reason: "http", status: 403, data: null };
    };
    await advanceTimers(2_000);
    expect(screen.getByText("Found 5 of 5 locations")).toBeInTheDocument();
    expect(
      WatchedBackgroundJobsStore.getMirrorState(scopeA, THIRD_JOB_ID).retired,
    ).toBe(true);
    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss Finding locations" }),
    );
    expect(screen.queryByText("Finding locations")).toBeNull();

    // Unmount view watcher so only shell reattacher manages discovery.
    rendered.rerender(<ctx.ShellTree />);
    await advanceTimers(0);
    const firstReadsBefore = ctx.counts.byId.get(FIRST_JOB_ID) ?? 0;
    const thirdReadsBefore = ctx.counts.byId.get(THIRD_JOB_ID) ?? 0;

    // Resolving the pre-retirement list keeps both FIRST and THIRD ignored.
    await act(async () => {
      olderList.resolve({
        kind: "rows",
        rows: [
          makeRow({ id: FIRST_JOB_ID, status: "running" }),
          makeRow({ id: THIRD_JOB_ID, status: "running" }),
        ],
      });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    expect(ctx.counts.byId.get(FIRST_JOB_ID)).toBe(firstReadsBefore);
    expect(ctx.counts.byId.get(THIRD_JOB_ID)).toBe(thirdReadsBefore);
    expect(screen.queryByText("Finding locations")).toBeNull();

    // Later post-retirement discovery triggers one getById before rendering.
    const recoveryDetail = makeDeferred<JobReply>();
    ctx.state.unfinishedHandler = () => {
      return {
        kind: "rows",
        rows: [
          makeRow({ id: FIRST_JOB_ID, status: "running" }),
          makeRow({ id: THIRD_JOB_ID, status: "running" }),
        ],
      };
    };
    thirdDetail = () => {
      return recoveryDetail.promise;
    };

    await _triggerReconnectDiscovery(ctx);
    expect(ctx.counts.unfinished).toBe(2);
    expect(ctx.counts.byId.get(FIRST_JOB_ID)).toBe(firstReadsBefore);
    expect(ctx.counts.byId.get(THIRD_JOB_ID)).toBe(thirdReadsBefore + 1);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([
      THIRD_JOB_ID,
    ]);
    expect(screen.queryByText("Finding locations")).toBeNull();
    expect(screen.queryByRole("button", { name: /cancel/i })).toBeNull();

    // Confirming running via getById renders the panel card and cancel button.
    await act(async () => {
      recoveryDetail.resolve({
        kind: "rows",
        rows: [
          makeRow({
            id: THIRD_JOB_ID,
            status: "running",
            progress_current: 4,
            progress_total: 10,
          }),
        ],
      });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText("Finding locations")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cancel Finding locations" }),
    ).toBeInTheDocument();
    expect(ctx.onError).not.toHaveBeenCalled();
    rendered.unmount();
  });

  it("re-retires silently after one detail read when post-retirement discovery still hits 403", async () => {
    const olderList = makeDeferred<JobReply>();
    let thirdDetail: () => Promise<JobReply> | JobReply = () => {
      return {
        kind: "rows",
        rows: [makeRow({ id: THIRD_JOB_ID, progress_current: 2 })],
      };
    };
    const ctx = createReattacherContext({
      initialUnfinished: () => {
        return olderList.promise;
      },
      initialById: () => {
        return thirdDetail();
      },
    });

    const rendered = render(<ctx.ShellTree />);
    const scopeA = await ctx.activateUser({ userId: USER_A_ID });
    rendered.rerender(
      <ctx.ShellTree>
        <ViewWatcher jobIds={[THIRD_JOB_ID, THIRD_JOB_ID]} />
      </ctx.ShellTree>,
    );
    await advanceTimers(0);
    expect(screen.getByText("Finding locations")).toBeInTheDocument();

    // Empty detail read retires THIRD while olderList is still pending.
    thirdDetail = () => {
      return { kind: "rows", rows: [] };
    };
    await advanceTimers(2_000);
    expect(
      WatchedBackgroundJobsStore.getMirrorState(scopeA, THIRD_JOB_ID).retired,
    ).toBe(true);
    expect(screen.queryByText("Finding locations")).toBeNull();

    rendered.rerender(<ctx.ShellTree />);
    await advanceTimers(0);
    const readsBeforeOlderList = ctx.counts.byId.get(THIRD_JOB_ID) ?? 0;

    // Older pre-retirement list stays ignored.
    await act(async () => {
      olderList.resolve({
        kind: "rows",
        rows: [makeRow({ id: THIRD_JOB_ID, status: "running" })],
      });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(ctx.counts.byId.get(THIRD_JOB_ID)).toBe(readsBeforeOlderList);

    // Newer discovery probes getById once and re-retires silently on 403.
    const deniedDetail = makeDeferred<JobReply>();
    ctx.state.unfinishedHandler = () => {
      return {
        kind: "rows",
        rows: [makeRow({ id: THIRD_JOB_ID, status: "running" })],
      };
    };
    thirdDetail = () => {
      return deniedDetail.promise;
    };

    await _triggerReconnectDiscovery(ctx);
    expect(ctx.counts.byId.get(THIRD_JOB_ID)).toBe(readsBeforeOlderList + 1);
    expect(screen.queryByText("Finding locations")).toBeNull();
    expect(screen.queryByRole("button", { name: /cancel/i })).toBeNull();

    await act(async () => {
      deniedDetail.resolve({
        kind: "failure",
        reason: "http",
        status: 403,
        data: null,
      });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    expect(
      WatchedBackgroundJobsStore.getMirrorState(scopeA, THIRD_JOB_ID).retired,
    ).toBe(true);
    expect(screen.queryByText("Finding locations")).toBeNull();
    expect(screen.queryByRole("button", { name: /cancel/i })).toBeNull();
    expect(ctx.onError).not.toHaveBeenCalled();
    rendered.unmount();
  });
});
