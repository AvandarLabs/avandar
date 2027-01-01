/**
 * Account-switch isolation, first-frame no-leakage, A-B-A same-ID remount,
 * unmount during in-flight wake/cancel, shell unmount orphan abort, and full
 * root teardown zero-listener tests for `BackgroundJobsReattacher`.
 */
import { setupI18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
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
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { JobProgressPanel } from "@/components/JobProgressPanel/JobProgressPanel";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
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
  USER_A_ID,
  USER_B_ID,
} from "./BackgroundJobsReattacher.fixtures";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";

const staticI18n = setupI18n({ locale: "en", messages: { en: {} } });

function _renderPanelWithoutEffects(): string {
  return renderToStaticMarkup(
    <MantineProvider>
      <I18nProvider i18n={staticI18n}>
        <JobProgressPanel />
      </I18nProvider>
    </MantineProvider>,
  );
}

describe("BackgroundJobsReattacher isolation and teardown", () => {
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

  it("clears retiring owner state before first paint of B, ignores late A callbacks, and isolates A-B-A with identical IDs", async () => {
    const lateDetailA = makeDeferred<JobReply>();
    let aFirstCalls = 0;
    let aSecondCalls = 0;
    const ctx = createReattacherContext({
      initialUnfinished: ({ userId }) => {
        if (userId === USER_A_ID) {
          return {
            kind: "rows",
            rows: [
              makeRow({ id: FIRST_JOB_ID, created_by: USER_A_ID }),
              makeRow({ id: SECOND_JOB_ID, created_by: USER_A_ID }),
            ],
          };
        }
        return { kind: "rows", rows: [] };
      },
      initialById: ({ jobId, userId }) => {
        if (userId === USER_A_ID && jobId === SECOND_JOB_ID) {
          aSecondCalls += 1;
          return {
            kind: "rows",
            rows: [
              makeRow({
                id: SECOND_JOB_ID,
                created_by: USER_A_ID,
                status: aSecondCalls === 1 ? "running" : "succeeded",
                result:
                  aSecondCalls === 1
                    ? null
                    : { foundCount: 2, notFoundCount: 0 },
              }),
            ],
          };
        }
        if (userId === USER_A_ID && jobId === FIRST_JOB_ID) {
          aFirstCalls += 1;
          if (aFirstCalls === 2) {
            return lateDetailA.promise;
          }
        }
        return {
          kind: "rows",
          rows: [
            makeRow({
              id: jobId,
              created_by: userId,
              progress_current: aFirstCalls,
              progress_total: 10,
            }),
          ],
        };
      },
    });

    const rendered = render(<ctx.ShellTree />);
    const scopeA = await ctx.activateUser({ userId: USER_A_ID });
    let unrelatedUpload!: ReturnType<typeof JobProgressStore.startJob>;
    act(() => {
      unrelatedUpload = JobProgressStore.startJob("Uploading CSV");
    });
    ctx.queryClient.setQueryData(["DatasetClient", "other"], { intact: true });

    // Advance 2 s: second job finishes (ended card visible) while first job's
    // second poll stays in flight at switch time.
    await advanceTimers(2_000);
    expect(aFirstCalls).toBe(2);
    expect(screen.getByText("Found 2 of 2 locations")).toBeInTheDocument();

    // Switch to User B.
    ctx.state.userId = USER_B_ID;
    act(() => {
      JobSession.beginTransition();
      JobSession.observe("SIGNED_IN", USER_B_ID);
    });

    const firstFrameHtml = _renderPanelWithoutEffects();
    expect(firstFrameHtml).toContain("Uploading CSV");
    expect(firstFrameHtml).not.toContain("Finding locations");
    expect(firstFrameHtml).not.toContain("Found 2 of 2 locations");

    await act(async () => {
      await JobSession.recheck();
      await vi.advanceTimersByTimeAsync(0);
    });

    const scopeKeyA = BackgroundJobKeys.scope(scopeA);
    expect(
      ctx.queryClient.getQueryCache().findAll({ queryKey: scopeKeyA }),
    ).toHaveLength(0);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    expect(
      JobProgressStore.getAllJobs().filter(({ entry }) => {
        return entry.background?.scope.userId === USER_A_ID;
      }),
    ).toHaveLength(0);
    expect(JobProgressStore.getJob(unrelatedUpload)?.label).toBe(
      "Uploading CSV",
    );
    expect(ctx.queryClient.getQueryData(["DatasetClient", "other"])).toEqual({
      intact: true,
    });

    // Resolve late A reply -> zero effects for A.
    await act(async () => {
      lateDetailA.resolve({
        kind: "rows",
        rows: [makeRow({ id: FIRST_JOB_ID, created_by: USER_A_ID })],
      });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    expect(
      ctx.queryClient.getQueryCache().findAll({ queryKey: scopeKeyA }),
    ).toHaveLength(0);

    // Return A -> B -> A with identical IDs gets a fresh generation and watch.
    const scopeA2 = await ctx.activateUser({
      userId: USER_A_ID,
      mainGeneration: 2,
    });
    expect(scopeA2.generation).not.toBe(scopeA.generation);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA2)).toEqual([
      FIRST_JOB_ID,
    ]);
    expect(ctx.onError).not.toHaveBeenCalled();
    rendered.unmount();
  });

  it("handles unmount cleanly during in-flight wake and cancel and ignores late shell list replies", async () => {
    const wakeGate = makeDeferred<JobReply>();
    const cancelGate = makeDeferred<JobReply>();
    const listGate = makeDeferred<JobReply>();
    let listAttempt = 0;
    const ctx = createReattacherContext({
      initialUnfinished: () => {
        listAttempt += 1;
        if (listAttempt === 1) {
          return {
            kind: "rows",
            rows: [makeRow({ id: FIRST_JOB_ID, status: "queued" })],
          };
        }
        return listGate.promise;
      },
      initialById: () => {
        return {
          kind: "rows",
          rows: [
            makeRow({
              id: FIRST_JOB_ID,
              status: "queued",
              heartbeat_at: null,
            }),
          ],
        };
      },
      initialWake: () => {
        return wakeGate.promise;
      },
      initialCancel: () => {
        return cancelGate.promise;
      },
    });

    const rendered = render(<ctx.ShellTree />);
    const scopeA = await ctx.activateUser({ userId: USER_A_ID });
    expect(ctx.counts.wake).toBe(1);
    fireEvent.click(
      screen.getByRole("button", { name: "Cancel Finding locations" }),
    );
    await advanceTimers(0);
    expect(ctx.counts.cancel).toBe(1);

    // Unmount shell while wake and cancel are still in flight.
    rendered.rerender(<ctx.ShellTree showShell={false} />);
    await act(async () => {
      wakeGate.resolve({ kind: "accepted", status: 204, data: null });
      cancelGate.resolve({ kind: "rpcAccepted", data: null });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(ctx.onError).not.toHaveBeenCalled();

    // Remount shell (starts deferred list #2), then unmount shell before reply.
    rendered.rerender(<ctx.ShellTree showShell={true} />);
    await advanceTimers(0);
    expect(listAttempt).toBe(2);
    rendered.rerender(<ctx.ShellTree showShell={false} />);
    await advanceTimers(0);
    expect(ctx.signals.unfinished[1]?.aborted).toBe(true);

    await act(async () => {
      listGate.resolve({
        kind: "rows",
        rows: [makeRow({ id: SECOND_JOB_ID, status: "running" })],
      });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(
      WatchedBackgroundJobsStore.get(scopeA, SECOND_JOB_ID),
    ).toBeUndefined();
    rendered.unmount();
  });

  it("releases all listeners and timers on full root teardown and performs no work after the last subscriber disappears", async () => {
    const ctx = createReattacherContext({
      initialUnfinished: () => {
        return {
          kind: "rows",
          rows: [makeRow({ id: FIRST_JOB_ID, status: "running" })],
        };
      },
    });
    let sessionListeners = 0;
    const origSessionSub = JobSession.subscribe;
    vi.spyOn(JobSession, "subscribe").mockImplementation(
      (listener, options) => {
        sessionListeners += 1;
        const unsub = origSessionSub(listener, options);
        return () => {
          sessionListeners -= 1;
          unsub();
        };
      },
    );
    let progressListeners = 0;
    const origProgressSub = JobProgressStore.subscribe;
    vi.spyOn(JobProgressStore, "subscribe").mockImplementation((listener) => {
      progressListeners += 1;
      const unsub = origProgressSub(listener);
      return () => {
        progressListeners -= 1;
        unsub();
      };
    });

    const rendered = render(<ctx.ShellTree />);
    const scopeA = await ctx.activateUser({ userId: USER_A_ID });
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([
      FIRST_JOB_ID,
    ]);

    const callsAtUnmount =
      ctx.counts.unfinished + (ctx.counts.byId.get(FIRST_JOB_ID) ?? 0);
    rendered.unmount();
    expect(sessionListeners).toBe(0);
    expect(progressListeners).toBe(0);

    await advanceTimers(60_000);
    expect(
      ctx.counts.unfinished + (ctx.counts.byId.get(FIRST_JOB_ID) ?? 0),
    ).toBe(callsAtUnmount);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    expect(
      ctx.queryClient
        .getQueryCache()
        .findAll({ queryKey: BackgroundJobKeys.scope(scopeA) }),
    ).toHaveLength(0);
    expect(ctx.onError).not.toHaveBeenCalled();
  });
});
