/**
 * Web cancellation must survive an automatic app update, even when the SDK
 * takes longer than the first reload attempt to read the browser session.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import {
  BackgroundJobClient,
  forJobSession,
} from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";
import { Logger } from "@/utils/Logger";
import {
  clickCancelTwice,
  createCancelTestContext,
  CREATOR_NO_DATASET_ID,
} from "./useBackgroundJob.cancel.fixtures";
import {
  advanceTimers,
  JOB_1_ID,
  makeDeferred,
  makeRunningRow,
  resetAllJobTestSingletons,
} from "./useBackgroundJob.fixtures";
import {
  configureWebAbortTransport,
  makeWebAbortSession,
} from "./useBackgroundJob.webAbort.fixtures";

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { auth: {}, from: vi.fn(), rpc: vi.fn() };
      },
    },
  };
});

async function _prepareWebJob(events: string[]) {
  const context = createCancelTestContext();
  const userId = CREATOR_NO_DATASET_ID;
  const session = makeWebAbortSession({ userId, token: "test-token" });
  const reply = { data: { session }, error: null };
  const gate = makeDeferred<typeof reply>();
  const getWebSession = vi.fn(async () => {
    return reply;
  });
  configureWebAbortTransport({
    userId,
    getWebSession,
    fetchImpl: async (input) => {
      const url = String(input);
      if (url.includes("/rpc/rpc_background_jobs__cancel")) {
        events.push("cancel");
        return new Response(null, { status: 204 });
      }
      if (url.includes("/jobs/wake")) {
        events.push("wake");
        return new Response(null, { status: 204 });
      }
      if (new URL(url).searchParams.has("created_by")) {
        return Response.json([]);
      }
      return Response.json([makeRunningRow({ created_by: userId })]);
    },
  });
  const scope = await context.activateUser({ userId });
  return {
    mount: () => {
      return context.mountJob(JOB_1_ID);
    },
    ticket: { scope, revision: JobSession.getSnapshot().revision },
    pauseNextRead: () => {
      getWebSession.mockReturnValueOnce(gate.promise);
    },
    release: () => {
      gate.resolve(reply);
    },
  };
}

describe("automatic reloads during web job cancellation", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    resetAllJobTestSingletons();
  });

  afterEach(() => {
    AvaQueryClient.clear();
    resetAllJobTestSingletons();
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends one cancel before reloading after a missing dashboard table", async () => {
    const events: string[] = [];
    vi.stubEnv("DEV", false);
    sessionStorage.clear();
    vi.stubGlobal("location", {
      ...window.location,
      reload: () => {
        events.push("reload");
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    vi.stubGlobal("caches", { keys: vi.fn().mockResolvedValue([]) });
    const job = await _prepareWebJob(events);
    const hook = job.mount();
    await advanceTimers(0);
    expect(UploadsInProgress.hasAny()).toBe(false);

    job.pauseNextRead();
    clickCancelTwice();
    expect.soft(UploadsInProgress.hasAny()).toBe(true);
    await advanceTimers(0);
    const missing = Object.assign(
      new Error(
        "Could not find the table 'public.dashboards' in the schema cache",
      ),
      { code: "PGRST205" },
    );
    await expect(
      AvaQueryClient.fetchQuery({
        queryKey: ["dashboards"],
        retry: false,
        queryFn: async () => {
          throw missing;
        },
      }),
    ).rejects.toBe(missing);
    expect(AppUpdateWait.getStatus()).toBe("waiting");
    await advanceTimers(5_000);
    expect.soft(events).toEqual([]);

    job.release();
    await advanceTimers(0);
    expect.soft(events).toEqual(["cancel"]);
    expect(UploadsInProgress.hasAny()).toBe(false);
    await advanceTimers(60_000);
    expect.soft(events).toEqual(["cancel", "reload"]);
    hook.unmount();
  });

  it.each(["unmount", "timeout"])(
    "releases the panel cancel on %s even if its session read is stuck",
    async (end) => {
      const events: string[] = [];
      const job = await _prepareWebJob(events);
      const hook = job.mount();
      await advanceTimers(0);
      job.pauseNextRead();
      clickCancelTwice();
      await advanceTimers(0);
      expect(UploadsInProgress.hasAny()).toBe(true);

      if (end === "unmount") {
        hook.unmount();
        await advanceTimers(0);
      } else {
        vi.spyOn(Logger, "error").mockImplementation(() => {});
        await advanceTimers(45_000);
      }
      expect(UploadsInProgress.hasAny()).toBe(false);
      job.release();
      await advanceTimers(0);
      expect(events).toEqual([]);
      if (end === "timeout") {
        hook.unmount();
      }
    },
  );

  it.each(["abort", "timeout"])(
    "releases a hung session read on %s without sending a late cancel",
    async (end) => {
      const events: string[] = [];
      const job = await _prepareWebJob(events);
      job.pauseNextRead();
      const controller = new AbortController();
      const client =
        end === "abort"
          ? forJobSession(job.ticket, controller.signal)
          : BackgroundJobClient;
      const settled = vi.fn();
      void client.cancel({ jobId: JOB_1_ID }).then(settled, settled);
      await advanceTimers(0);
      expect.soft(UploadsInProgress.hasAny()).toBe(true);
      if (end === "abort") {
        controller.abort();
        await advanceTimers(0);
      } else {
        await advanceTimers(44_999);
        expect.soft(UploadsInProgress.hasAny()).toBe(true);
        await advanceTimers(1);
      }
      expect
        .soft(settled)
        .toHaveBeenCalledWith(expect.objectContaining({ kind: "transient" }));
      expect(UploadsInProgress.hasAny()).toBe(false);

      job.release();
      await advanceTimers(0);
      expect(events).toEqual([]);
    },
  );

  it.each(["getById", "getUnfinishedForCurrentUser", "wake"] as const)(
    "lets automatic reloads proceed during %s",
    async (op) => {
      const job = await _prepareWebJob([]);
      job.pauseNextRead();
      const pending =
        op === "getById"
          ? BackgroundJobClient.getById({ jobId: JOB_1_ID })
          : BackgroundJobClient[op]();
      await advanceTimers(0);
      expect(UploadsInProgress.hasAny()).toBe(false);
      job.release();
      await pending;
    },
  );
});
