/** Starting, waking, cancelling and finding runs from the window. */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("$/db/supabase/AvaSupabase", () => {
  const fail = vi.fn(() => {
    throw new Error("Unexpected Supabase request");
  });
  return {
    AvaSupabase: {
      db: () => {
        return { from: fail, rpc: fail };
      },
    },
  };
});

import { JobWakeError } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { createExpectedGeocodeBinding } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import {
  TEST_CHAINS,
  TEST_JOB_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  LOCATED_ID,
  OTHER_ID,
  OWNER_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import {
  makeWindowSettings,
  openTestWindow,
  OTHER_USER_ID,
  resetTestWindow,
} from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/__tests__/createFindLocationsServices.fixtures";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";

const START = {
  datasetId: LOCATED_ID,
  chains: TEST_CHAINS,
  expectedBinding: createExpectedGeocodeBinding(makeWindowSettings()),
};

/** A fetch that answers every job request with `reply`. */
function _answerWith(reply: () => Response) {
  return vi.fn<typeof fetch>(async () => {
    return reply();
  });
}

const QUEUED_RUN = createBackgroundJobFixture({
  id: TEST_JOB_ID,
  created_by: OWNER_ID,
});

/** Answers every read with the test run in `status`. */
function _answerWithRun(status: BackgroundJob.T["status"]) {
  return _answerWith(() => {
    return Response.json([{ ...QUEUED_RUN, status }]);
  });
}

/**
 * Answers each read of the running jobs with one queued run. Such a read asks
 * for page after page until one is empty, so it takes two requests.
 */
function _answerWithRunningJob() {
  const fetchImpl = vi.fn<typeof fetch>();
  return fetchImpl.mockImplementation(async () => {
    return fetchImpl.mock.calls.length % 2 === 0
      ? Response.json([])
      : Response.json([QUEUED_RUN]);
  });
}

function _signal(): AbortSignal {
  return new AbortController().signal;
}

afterEach(() => {
  resetTestWindow();
});

describe("startRun", () => {
  it("sends the agreed addresses and settings once and returns the run", async () => {
    const fetchImpl = _answerWith(() => {
      return Response.json(TEST_JOB_ID);
    });
    const { services } = await openTestWindow({ fetchImpl });

    expect(await services.startRun(START)).toBe(TEST_JOB_ID);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body))).toStrictEqual(
      {
        p_dataset_id: LOCATED_ID,
        p_chains: TEST_CHAINS,
        p_expected_binding: START.expectedBinding,
      },
    );
  });

  it.each([
    {
      label: "the window already closed",
      start: START,
      end: ({ closeWindow }: { closeWindow: () => void }) => {
        closeWindow();
      },
    },
    {
      label: "another person signed in",
      start: START,
      end: () => {
        JobSession.observe("SIGNED_IN", OTHER_USER_ID);
      },
    },
    {
      label: "the run is for another dataset",
      start: { ...START, datasetId: OTHER_ID },
      end: () => {},
    },
  ])("sends nothing when $label", async ({ start, end }) => {
    const fetchImpl = vi.fn<typeof fetch>();
    const testWindow = await openTestWindow({ fetchImpl });

    end(testWindow);

    await expect(testWindow.services.startRun(start)).rejects.toThrow();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("returns the run of a start already sent when the window closes", async () => {
    const reply = Promise.withResolvers<Response>();
    const fetchImpl = vi.fn<typeof fetch>(() => {
      return reply.promise;
    });
    const { closeWindow, services } = await openTestWindow({ fetchImpl });
    const start = services.startRun(START);
    await vi.waitFor(() => {
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    closeWindow();
    reply.resolve(Response.json(TEST_JOB_ID));

    expect(await start).toBe(TEST_JOB_ID);
  });

  it("refuses on the desktop without sending anything", async () => {
    const callIpcExecute = vi.fn();
    const { services } = await openTestWindow({ callIpcExecute });

    await expect(services.startRun(START)).rejects.toThrow();
    expect(callIpcExecute).not.toHaveBeenCalled();
  });

  it("refuses while the desktop app is still loading its bridge", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const { services } = await openTestWindow({ fetchImpl });
    vi.stubGlobal("window", { __electrobunWebviewId: 1 });

    await expect(services.startRun(START)).rejects.toThrow();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("wake", () => {
  it("still wakes the server after the window closed", async () => {
    const fetchImpl = _answerWith(() => {
      return new Response(null, { status: 204 });
    });
    const { closeWindow, services } = await openTestWindow({ fetchImpl });

    closeWindow();
    await services.wake({ signal: _signal() });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("reports the server's status when it has no way to find locations", async () => {
    const { services } = await openTestWindow({
      fetchImpl: _answerWith(() => {
        return new Response(null, { status: 503 });
      }),
    });

    const failure = await services
      .wake({ signal: _signal() })
      .catch((error) => {
        return error;
      });

    expect(failure).toBeInstanceOf(JobWakeError);
    expect(failure.status).toBe(503);
  });
});

describe("cancelRun", () => {
  it("still cancels the run after the window closed", async () => {
    const fetchImpl = _answerWith(() => {
      return new Response(null, { status: 204 });
    });
    const { closeWindow, services } = await openTestWindow({ fetchImpl });

    closeWindow();
    await services.cancelRun({ jobId: TEST_JOB_ID });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe("isRunCancelled", () => {
  it.each([
    { status: "cancelled", isCancelled: true },
    { status: "queued", isCancelled: false },
    { status: "running", isCancelled: false },
    { status: "succeeded", isCancelled: false },
    { status: "failed", isCancelled: false },
  ] as const)(
    "is $isCancelled for a run that reads as $status",
    async ({ status, isCancelled }) => {
      const { services } = await openTestWindow({
        fetchImpl: _answerWithRun(status),
      });

      expect(
        await services.isRunCancelled({
          jobId: TEST_JOB_ID,
          signal: _signal(),
        }),
      ).toBe(isCancelled);
    },
  );

  it("is false for a run that cannot be found", async () => {
    const { services } = await openTestWindow({
      fetchImpl: _answerWith(() => {
        return Response.json([]);
      }),
    });

    expect(
      await services.isRunCancelled({ jobId: TEST_JOB_ID, signal: _signal() }),
    ).toBe(false);
  });
});

describe("refreshRunningJobs", () => {
  it("shows the person's running run with nothing watching for it, even after the window closed", async () => {
    const fetchImpl = _answerWithRunningJob();
    const { closeWindow, services, ticket } = await openTestWindow({
      fetchImpl,
    });

    closeWindow();
    await services.refreshRunningJobs({ signal: _signal() });

    expect(fetchImpl).toHaveBeenCalled();
    expect(WatchedBackgroundJobsStore.activeIds(ticket.scope)).toStrictEqual([
      TEST_JOB_ID,
    ]);
  });

  it("reads again on every call", async () => {
    const fetchImpl = _answerWithRunningJob();
    const { services } = await openTestWindow({ fetchImpl });

    await services.refreshRunningJobs({ signal: _signal() });
    await services.refreshRunningJobs({ signal: _signal() });

    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  it("rejects when the read fails", async () => {
    const { services } = await openTestWindow({
      fetchImpl: _answerWith(() => {
        return new Response(null, { status: 500 });
      }),
    });

    await expect(
      services.refreshRunningJobs({ signal: _signal() }),
    ).rejects.toThrow();
  });

  it("rejects without sending anything while offline", async () => {
    let isOnline = true;
    const fetchImpl = vi.fn<typeof fetch>();
    const { services } = await openTestWindow({
      fetchImpl,
      isOnline: () => {
        return isOnline;
      },
    });
    isOnline = false;

    await expect(
      services.refreshRunningJobs({ signal: _signal() }),
    ).rejects.toThrow();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    {
      label: "another person signs in",
      stop: () => {
        JobSession.observe("SIGNED_IN", OTHER_USER_ID);
      },
    },
    {
      label: "its time runs out",
      stop: ({ limit }: { limit: AbortController }) => {
        limit.abort();
      },
    },
  ])("shows no run when $label during the read", async ({ stop }) => {
    const reply = Promise.withResolvers<Response>();
    const fetchImpl = vi.fn<typeof fetch>(() => {
      return reply.promise;
    });
    const { services, ticket } = await openTestWindow({ fetchImpl });
    const limit = new AbortController();
    const refresh = services.refreshRunningJobs({ signal: limit.signal });
    const outcome = expect(refresh).rejects.toThrow();
    await vi.waitFor(() => {
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    stop({ limit });
    reply.resolve(Response.json([QUEUED_RUN]));

    await outcome;
    expect(WatchedBackgroundJobsStore.activeIds(ticket.scope)).toHaveLength(0);
  });
});

describe("a run started before another person signed in", () => {
  it.each([
    {
      name: "wake",
      call: ({ services }: Awaited<ReturnType<typeof openTestWindow>>) => {
        return services.wake({ signal: _signal() });
      },
    },
    {
      name: "cancel",
      call: ({ services }: Awaited<ReturnType<typeof openTestWindow>>) => {
        return services.cancelRun({ jobId: TEST_JOB_ID });
      },
    },
    {
      name: "read",
      call: ({ services }: Awaited<ReturnType<typeof openTestWindow>>) => {
        return services.isRunCancelled({
          jobId: TEST_JOB_ID,
          signal: _signal(),
        });
      },
    },
  ])("sends no $name for it", async ({ call }) => {
    const fetchImpl = _answerWith(() => {
      return Response.json(TEST_JOB_ID);
    });
    const testWindow = await openTestWindow({ fetchImpl });
    await testWindow.services.startRun(START);

    JobSession.observe("SIGNED_IN", OTHER_USER_ID);

    await expect(call(testWindow)).rejects.toThrow();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
