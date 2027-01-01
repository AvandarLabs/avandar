// @vitest-environment happy-dom
/**
 * An automatic app update must not reload the page between sending a run and
 * saving its consent entry, or while a refused wake is cancelling the run.
 */
import "fake-indexeddb/auto";
import Dexie from "dexie";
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
const NEXT_TRY_MS = 60_000;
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

  /**
   * Makes the browser database hold the next consent entry until `release`
   * runs. Everything above the insert is the app's own code.
   */
  function _holdConsentInsert() {
    const gate = Promise.withResolvers<void>();
    const table = page.AvaDexie.DB.ConsentAuditEntry;
    const insert = table.add.bind(table);
    const add = vi.spyOn(table, "add").mockImplementationOnce((entry) => {
      return Dexie.Promise.resolve(
        gate.promise.then(() => {
          return insert(entry);
        }),
      );
    });
    return { add, release: gate.resolve };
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

  it("waits for a pending start and its consent entry, then reloads once", async () => {
    const reply = Promise.withResolvers<Response>();
    page.server.start.mockReturnValue(reply.promise);
    const outcome = page.start();

    page.AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(FIRST_TRY_MS);
    expect(reloadMock).not.toHaveBeenCalled();
    expect(page.AppUpdateWait.getStatus()).toBe("waiting");

    reply.resolve(Response.json(page.flow.TEST_JOB_ID));
    expect(await outcome).toStrictEqual({
      kind: "started",
      jobId: page.flow.TEST_JOB_ID,
    });
    expect(await page.readConsentEntries()).toHaveLength(1);
    expect(reloadMock).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(NEXT_TRY_MS);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    expect(page.server.start).toHaveBeenCalledTimes(1);
    expect(await page.readConsentEntries()).toHaveLength(1);
  });

  it("waits for a pending consent entry, then reloads once", async () => {
    const { add, release } = _holdConsentInsert();
    const outcome = page.start();
    await _waitUntil(() => {
      expect(add).toHaveBeenCalledTimes(1);
    });

    page.AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(FIRST_TRY_MS);
    expect(reloadMock).not.toHaveBeenCalled();
    expect(page.server.start).toHaveBeenCalledTimes(1);

    release();
    await outcome;
    const entries = await page.readConsentEntries();
    expect(entries).toEqual([
      expect.objectContaining({
        context: "find_locations",
        decision: "approved",
        userId: page.flow.TEST_USER_ID,
        workspaceId: page.flow.TEST_WORKSPACE_ID,
        valueCount: 3,
      }),
    ]);
    page.flow.TEST_CHAINS.forEach(({ addressText }) => {
      expect(JSON.stringify(entries)).not.toContain(addressText);
    });

    await vi.advanceTimersByTimeAsync(NEXT_TRY_MS);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    expect(page.server.start).toHaveBeenCalledTimes(1);
  });

  it.each([
    {
      label: "the start is refused",
      reply: async () => {
        return Response.json({ hint: "already_running" }, { status: 400 });
      },
    },
    {
      label: "the reply to the start is lost",
      reply: async () => {
        throw new TypeError("Failed to fetch");
      },
    },
  ])(
    "reloads at the first try and saves no entry when $label",
    async ({ reply }) => {
      page.server.start.mockImplementation(reply);
      // Looking for the run never holds the reload.
      page.services.refreshRunningJobs = () => {
        return new Promise<void>(() => {});
      };

      void page.start();
      await _flush();
      page.AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
      await vi.advanceTimersByTimeAsync(FIRST_TRY_MS);

      expect(reloadMock).toHaveBeenCalledTimes(1);
      expect(page.server.start).toHaveBeenCalledTimes(1);
      expect(await page.readConsentEntries()).toEqual([]);
    },
  );

  it("gives up after 45 seconds on a start that cannot be sent", async () => {
    const releaseRead = page.holdNextSessionRead();
    const outcome = page.start();

    await vi.advanceTimersByTimeAsync(REQUEST_LIMIT_MS - 1);
    expect(page.UploadsInProgress.hasAny()).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(page.UploadsInProgress.hasAny()).toBe(false);

    releaseRead();
    await _flush();
    expect(await outcome).toStrictEqual({
      kind: "failed",
      failure: { kind: "unknown", didRefreshRunningJobs: true },
    });
    expect(page.server.start).not.toHaveBeenCalled();
    expect(await page.readConsentEntries()).toEqual([]);
  });

  it("stops holding when the consent entry cannot be saved", async () => {
    page.services.recordConsent = vi.fn(async () => {
      throw new Error("The browser database is full");
    });

    await page.start();

    expect(page.UploadsInProgress.hasAny()).toBe(false);
    expect(page.services.recordConsent).toHaveBeenCalledTimes(1);
    expect(page.server.start).toHaveBeenCalledTimes(1);
  });

  it("does not hold the reload while waking the server", async () => {
    page.server.wake.mockReturnValue(new Promise<Response>(() => {}));

    void page.start();
    await _waitUntil(() => {
      expect(page.server.wake).toHaveBeenCalledTimes(1);
    });
    page.AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(FIRST_TRY_MS);

    expect(reloadMock).toHaveBeenCalledTimes(1);
    expect(await page.readConsentEntries()).toHaveLength(1);
  });

  it.each([
    {
      label: "another person signs in",
      interrupt: () => {
        page.JobSession.observe("SIGNED_IN", OTHER_USER_ID);
      },
      wakeCount: 0,
    },
    {
      label: "the window closes",
      interrupt: () => {
        page.closeWindow();
      },
      wakeCount: 1,
    },
  ])(
    "saves one entry for the person who started and wakes the server $wakeCount times when $label during the write",
    async ({ interrupt, wakeCount }) => {
      const { add, release } = _holdConsentInsert();
      const outcome = page.start();
      await _waitUntil(() => {
        expect(add).toHaveBeenCalledTimes(1);
      });

      interrupt();
      release();
      await outcome;

      expect(await page.readConsentEntries()).toEqual([
        expect.objectContaining({
          userId: page.flow.TEST_USER_ID,
          workspaceId: page.flow.TEST_WORKSPACE_ID,
        }),
      ]);
      expect(page.server.start).toHaveBeenCalledTimes(1);
      expect(page.server.wake).toHaveBeenCalledTimes(wakeCount);
      expect(page.server.cancel).not.toHaveBeenCalled();
      expect(page.UploadsInProgress.hasAny()).toBe(false);
    },
  );
});
