// @vitest-environment happy-dom
/**
 * How long an automatic app update waits for a refused wake to be cancelled,
 * and for session reads that never answer.
 */
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadRunTestPage } from "@/views/DataManagerApp/FindLocationsModal/RunStep/startLocationsRun/__tests__/startLocationsRun.update.fixtures";
import type { RunTestPage } from "@/views/DataManagerApp/FindLocationsModal/RunStep/startLocationsRun/__tests__/startLocationsRun.update.fixtures";

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { auth: {}, from: vi.fn(), rpc: vi.fn() };
      },
    },
  };
});

const FIRST_TRY_MS = 5_000;
const REQUEST_LIMIT_MS = 45_000;
// The first page load compiles every module a run touches, which can take
// longer than the default limit on a busy machine.
const PAGE_LOAD_LIMIT_MS = 60_000;
const MAIN_TABLE_IS_MISSING = Object.assign(
  new Error("Could not find the table 'public.dashboards' in the schema cache"),
  { code: "PGRST205" },
);
const OTHER_USER_ID = "55555555-5555-4555-8555-555555555555";

describe("startLocationsRun during an automatic app update", () => {
  let reloadMock: ReturnType<typeof vi.fn>;
  let page: RunTestPage;

  /** Lets queued promises and due timers run without moving the clock. */
  async function _flush(): Promise<void> {
    await vi.advanceTimersByTimeAsync(0);
  }

  /** Waits for `assertion` to hold without moving the clock. */
  async function _waitUntil(assertion: () => void): Promise<void> {
    await vi.waitFor(assertion, { interval: 0 });
  }

  beforeEach(async () => {
    // Real immediates let the browser database finish its own work.
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "Date",
      ],
    });
    vi.stubEnv("DEV", false);
    sessionStorage.clear();
    reloadMock = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload: reloadMock });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    vi.stubGlobal("caches", { keys: vi.fn().mockResolvedValue([]) });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    page = await loadRunTestPage();
    await page.AvaDexie.DB.ConsentAuditEntry.clear();
  }, PAGE_LOAD_LIMIT_MS);

  afterEach(() => {
    page.JobSession.__resetForTests();
    page.AvaDexie.DB.close();
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe("when the server refuses to wake with 503", () => {
    /** Starts a run whose cancel hangs on reading the session. */
    async function _startWithStuckCancel() {
      let releaseRead = () => {};
      page.server.wake.mockImplementation(async () => {
        releaseRead = page.holdNextSessionRead();
        return new Response(null, { status: 503 });
      });
      page.setRunStatus("queued");
      const outcome = page.start();
      await _waitUntil(() => {
        expect(page.server.wake).toHaveBeenCalledTimes(1);
        expect(page.UploadsInProgress.hasAny()).toBe(true);
      });
      return {
        outcome,
        resumeRead: async () => {
          releaseRead();
          await _flush();
        },
      };
    }

    it("holds the reload for a stuck cancel up to 45 seconds and never sends it late", async () => {
      const { outcome, resumeRead } = await _startWithStuckCancel();

      page.AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
      await vi.advanceTimersByTimeAsync(FIRST_TRY_MS);
      expect(reloadMock).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(REQUEST_LIMIT_MS - FIRST_TRY_MS - 1);
      expect(page.UploadsInProgress.hasAny()).toBe(true);
      await vi.advanceTimersByTimeAsync(1);
      expect(page.UploadsInProgress.hasAny()).toBe(false);

      await resumeRead();
      expect(page.server.cancel).not.toHaveBeenCalled();
      expect(await outcome).toStrictEqual({
        kind: "started",
        jobId: page.flow.TEST_JOB_ID,
      });
    });

    it.each([
      { label: "the window stays open", interrupt: () => {} },
      {
        label: "the window closes first",
        interrupt: () => {
          page.closeWindow();
        },
      },
    ])(
      "sends one cancel and reports a missing setup when $label",
      async ({ interrupt }) => {
        const { outcome, resumeRead } = await _startWithStuckCancel();
        page.setRunStatus("cancelled");

        interrupt();
        await vi.advanceTimersByTimeAsync(FIRST_TRY_MS);
        await resumeRead();

        expect(await outcome).toStrictEqual({
          kind: "failed",
          failure: { kind: "not_set_up" },
        });
        expect(page.server.cancel).toHaveBeenCalledTimes(1);
        expect(page.server.start).toHaveBeenCalledTimes(1);
        expect(page.UploadsInProgress.hasAny()).toBe(false);
      },
    );

    it.each([
      {
        label: "the connection comes back",
        interrupt: async () => {
          page.JobSession.suspend(page.ticket);
          await page.JobSession.recheck();
        },
      },
      {
        label: "another person signs in",
        interrupt: async () => {
          page.JobSession.observe("SIGNED_IN", OTHER_USER_ID);
        },
      },
    ])(
      "sends no cancel and keeps the run when $label first",
      async ({ interrupt }) => {
        const { outcome, resumeRead } = await _startWithStuckCancel();
        page.setRunStatus("cancelled");

        await interrupt();
        await resumeRead();

        expect(await outcome).toStrictEqual({
          kind: "started",
          jobId: page.flow.TEST_JOB_ID,
        });
        expect(page.server.cancel).not.toHaveBeenCalled();
        expect(page.server.start).toHaveBeenCalledTimes(1);
        expect(page.UploadsInProgress.hasAny()).toBe(false);
      },
    );
  });

  describe("when every session read hangs", () => {
    /** Presses once and records the outcome when it settles. */
    function _startAndWatch() {
      const onOutcome = vi.fn();
      void page.start().then(onOutcome);
      return onOutcome;
    }

    /** Waits until the run is accepted and its consent entry is saved. */
    async function _waitUntilAccepted(): Promise<void> {
      await _waitUntil(() => {
        expect(page.server.start).toHaveBeenCalledTimes(1);
        expect(page.UploadsInProgress.hasAny()).toBe(false);
      });
      await _flush();
    }

    it("reports an unknown outcome within 90 seconds of a start and sends nothing late", async () => {
      const releaseReads = page.holdSessionReads();
      const onOutcome = _startAndWatch();

      await vi.advanceTimersByTimeAsync(REQUEST_LIMIT_MS - 1);
      expect(page.UploadsInProgress.hasAny()).toBe(true);
      await vi.advanceTimersByTimeAsync(1);
      expect(page.UploadsInProgress.hasAny()).toBe(false);
      expect(onOutcome).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(REQUEST_LIMIT_MS);
      expect(onOutcome.mock.calls).toStrictEqual([
        [
          {
            kind: "failed",
            failure: { kind: "unknown", didRefreshRunningJobs: false },
          },
        ],
      ]);

      releaseReads();
      await _flush();
      expect(page.server.start).not.toHaveBeenCalled();
      expect(page.server.read).not.toHaveBeenCalled();
      expect(await page.readConsentEntries()).toEqual([]);
    });

    it("returns the accepted run within 45 seconds of a wake and sends nothing late", async () => {
      let releaseReads = () => {};
      page.server.start.mockImplementation(async () => {
        releaseReads = page.holdSessionReads();
        return Response.json(page.flow.TEST_JOB_ID);
      });
      const onOutcome = _startAndWatch();
      await _waitUntilAccepted();

      await vi.advanceTimersByTimeAsync(REQUEST_LIMIT_MS);
      expect(onOutcome.mock.calls).toStrictEqual([
        [{ kind: "started", jobId: page.flow.TEST_JOB_ID }],
      ]);

      // Looking for the run afterwards has its own limit.
      await vi.advanceTimersByTimeAsync(REQUEST_LIMIT_MS);
      releaseReads();
      await _flush();
      expect(page.server.wake).not.toHaveBeenCalled();
      expect(page.server.read).not.toHaveBeenCalled();
      expect(page.server.start).toHaveBeenCalledTimes(1);
    });

    it("returns the accepted run within 90 seconds of a 503 and sends nothing late", async () => {
      let releaseReads = () => {};
      page.server.wake.mockImplementation(async () => {
        releaseReads = page.holdSessionReads();
        return new Response(null, { status: 503 });
      });
      const onOutcome = _startAndWatch();
      await _waitUntil(() => {
        expect(page.server.wake).toHaveBeenCalledTimes(1);
      });
      await _flush();

      await vi.advanceTimersByTimeAsync(REQUEST_LIMIT_MS);
      expect(page.UploadsInProgress.hasAny()).toBe(false);
      expect(onOutcome).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(REQUEST_LIMIT_MS);
      expect(onOutcome.mock.calls).toStrictEqual([
        [{ kind: "started", jobId: page.flow.TEST_JOB_ID }],
      ]);

      await vi.advanceTimersByTimeAsync(REQUEST_LIMIT_MS);
      releaseReads();
      await _flush();
      expect(page.server.cancel).not.toHaveBeenCalled();
      expect(page.server.read).not.toHaveBeenCalled();
      expect(page.server.wake).toHaveBeenCalledTimes(1);
      expect(page.server.start).toHaveBeenCalledTimes(1);
    });
  });
});
