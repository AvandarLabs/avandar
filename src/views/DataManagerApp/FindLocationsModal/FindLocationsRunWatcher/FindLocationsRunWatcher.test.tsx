import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  advanceTimers,
  createJobTestContext,
  JOB_1_ID,
  makeDeferred,
  makeJobRow,
  makeRunningRow,
  resetAllJobTestSingletons,
  rowsReply,
  settleDeferred,
} from "@/hooks/jobs/useBackgroundJob/__tests__/useBackgroundJob.fixtures";
import { act, render } from "@/test-utils";
import {
  allowDatasetRead,
  LOCATED_ID,
  LOCATED_KEYS,
  makeReadTicket,
  OWNER_ID,
  showQuery,
  signIn,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import { FindLocationsRunWatcher } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsRunWatcher/FindLocationsRunWatcher";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { User } from "$/models/User/User";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";

const OTHER_USER_ID = "66666666-6666-4666-8666-666666666666" as User.Id;

const FINISHED_ROW = makeJobRow({
  status: "succeeded",
  workspace_id: WORKSPACE_ID,
  result: { foundCount: 3, notFoundCount: 1 },
});

let queryClient: QueryClient;
let onFinished: ReturnType<typeof vi.fn<() => void>>;

/** Signs in on the web, where every job read answers `getRows()`. */
async function _signInWithRun(
  getRows: () => ReadonlyArray<BackgroundJob.T<"DBRead">>,
) {
  const request = vi.fn<typeof fetch>(async () => {
    return new Response(JSON.stringify(getRows()), { status: 200 });
  });
  await act(async () => {
    await signIn(OWNER_ID, request);
  });
  return request;
}

function _mountWatchers(count = 1) {
  return render(
    <QueryClientProvider client={queryClient}>
      {Array.from({ length: count }, (_, index) => {
        return (
          <FindLocationsRunWatcher
            key={index}
            jobId={JOB_1_ID}
            onFinished={onFinished}
          />
        );
      })}
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  resetAllJobTestSingletons();
  LocationReadScope.resetForTest();
  queryClient = new QueryClient();
  onFinished = vi.fn<() => void>();
});

afterEach(() => {
  resetAllJobTestSingletons();
  queryClient.clear();
  vi.restoreAllMocks();
  LocationReadScope.resetForTest();
  vi.useRealTimers();
});

describe("a run that finished", () => {
  it.each([
    { outcome: "succeeded, finding some", row: FINISHED_ROW },
    {
      outcome: "failed after finding some",
      row: makeJobRow({ ...FINISHED_ROW, status: "failed" }),
    },
    {
      outcome: "was cancelled after finding some",
      row: makeJobRow({ ...FINISHED_ROW, status: "cancelled" }),
    },
  ])(
    "reports a run that $outcome only once its dataset is up to date",
    async ({ row }) => {
      const access = makeDeferred<LocationReadScopeTicket>();
      allowDatasetRead().mockReturnValue(access.promise);
      await _signInWithRun(() => {
        return [row];
      });
      const { observer } = showQuery({
        queryClient,
        queryKey: LOCATED_KEYS.found,
      });

      _mountWatchers();
      await advanceTimers(5_000);
      expect(onFinished).not.toHaveBeenCalled();

      await settleDeferred(access, makeReadTicket());
      expect(onFinished).toHaveBeenCalledTimes(1);
      expect(observer.getCurrentResult().data).toBe("read 2");

      await advanceTimers(60_000);
      expect(onFinished).toHaveBeenCalledTimes(1);
    },
  );

  it("waits for a run that is still going", async () => {
    allowDatasetRead();
    let row = makeRunningRow({ workspace_id: WORKSPACE_ID });
    await _signInWithRun(() => {
      return [row];
    });
    _mountWatchers();
    await advanceTimers(2_000);
    expect(onFinished).not.toHaveBeenCalled();

    row = FINISHED_ROW;
    await advanceTimers(2_000);

    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it("refreshes once for two watchers and tells each one", async () => {
    const authorize = allowDatasetRead();
    await _signInWithRun(() => {
      return [FINISHED_ROW];
    });

    _mountWatchers(2);
    await advanceTimers(0);

    expect(authorize).toHaveBeenCalledTimes(1);
    expect(onFinished).toHaveBeenCalledTimes(2);
  });

  it("tells a watcher that opens later without reading the views again", async () => {
    allowDatasetRead();
    await _signInWithRun(() => {
      return [FINISHED_ROW];
    });
    const { queryFn } = showQuery({
      queryClient,
      queryKey: LOCATED_KEYS.found,
    });
    const { unmount } = _mountWatchers();
    await advanceTimers(0);
    unmount();
    onFinished.mockClear();
    const readsAfterRefresh = queryFn.mock.calls.length;

    _mountWatchers();
    await advanceTimers(0);

    expect(queryFn).toHaveBeenCalledTimes(readsAfterRefresh);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });
});

describe("a run whose outcome cannot be shown", () => {
  it.each([
    { answer: "no run", status: 200, body: "[]" },
    { answer: "no access to the run", status: 403, body: "{}" },
  ])("reports nothing when the server finds $answer", async (reply) => {
    const authorize = allowDatasetRead();
    await act(async () => {
      await signIn(OWNER_ID, async () => {
        return new Response(reply.body, { status: reply.status });
      });
    });

    _mountWatchers();
    await advanceTimers(5_000);

    expect(authorize).not.toHaveBeenCalled();
    expect(onFinished).not.toHaveBeenCalled();
  });

  it("reports nothing while nobody is signed in", async () => {
    const authorize = allowDatasetRead();

    _mountWatchers();
    await advanceTimers(5_000);

    expect(authorize).not.toHaveBeenCalled();
    expect(onFinished).not.toHaveBeenCalled();
  });

  it("reads nothing for a person who lost access to the dataset", async () => {
    allowDatasetRead().mockRejectedValue(
      new WorkspaceRelationsDeniedError({
        workspaceId: WORKSPACE_ID,
        deniedDatasetIds: [LOCATED_ID],
      }),
    );
    await _signInWithRun(() => {
      return [FINISHED_ROW];
    });
    const { queryFn } = showQuery({
      queryClient,
      queryKey: LOCATED_KEYS.found,
    });

    _mountWatchers();
    await advanceTimers(5_000);

    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(onFinished).not.toHaveBeenCalled();
  });

  it("reports nothing when access ended after the run was refreshed", async () => {
    const authorize = allowDatasetRead();
    await _signInWithRun(() => {
      return [FINISHED_ROW];
    });
    const { unmount } = _mountWatchers();
    await advanceTimers(0);
    expect(onFinished).toHaveBeenCalledTimes(1);
    unmount();
    onFinished.mockClear();
    authorize.mockRejectedValue(
      new WorkspaceRelationsDeniedError({
        workspaceId: WORKSPACE_ID,
        deniedDatasetIds: [LOCATED_ID],
      }),
    );

    _mountWatchers();
    await advanceTimers(5_000);

    expect(onFinished).not.toHaveBeenCalled();
  });

  it("reports nothing on the desktop, whose own copy is not updated", async () => {
    const authorize = allowDatasetRead();
    const { harness } = createJobTestContext({
      initialById: () => {
        return rowsReply(FINISHED_ROW);
      },
    });
    await harness.activateUser({ userId: OWNER_ID });

    _mountWatchers();
    await advanceTimers(5_000);

    expect(harness.getById).toHaveBeenCalledTimes(1);
    expect(authorize).not.toHaveBeenCalled();
    expect(onFinished).not.toHaveBeenCalled();
  });

  it("reports nothing after another person signs in", async () => {
    const access = makeDeferred<LocationReadScopeTicket>();
    allowDatasetRead().mockReturnValue(access.promise);
    await _signInWithRun(() => {
      return [FINISHED_ROW];
    });
    _mountWatchers();
    await advanceTimers(0);
    const readTicket = makeReadTicket();

    await act(async () => {
      await signIn(OTHER_USER_ID, async () => {
        return new Response("[]", { status: 200 });
      });
    });
    await settleDeferred(access, readTicket);
    await advanceTimers(5_000);

    expect(onFinished).not.toHaveBeenCalled();
  });

  it("reports nothing after the watcher closes", async () => {
    const access = makeDeferred<LocationReadScopeTicket>();
    allowDatasetRead().mockReturnValue(access.promise);
    await _signInWithRun(() => {
      return [FINISHED_ROW];
    });
    const { unmount } = _mountWatchers();
    await advanceTimers(0);

    unmount();
    await settleDeferred(access, makeReadTicket());

    expect(onFinished).not.toHaveBeenCalled();
  });
});

describe("a refresh that fails", () => {
  it("reports nothing, starts no run, and refreshes when opened again", async () => {
    const authorize = allowDatasetRead().mockRejectedValue(
      new Error("unavailable"),
    );
    const request = await _signInWithRun(() => {
      return [FINISHED_ROW];
    });
    const { unmount } = _mountWatchers();
    await advanceTimers(60_000);

    expect(onFinished).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.[1]?.method ?? "GET").toBe("GET");

    unmount();
    authorize.mockImplementation(async () => {
      return makeReadTicket();
    });
    _mountWatchers();
    await advanceTimers(0);

    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it("refreshes again once the session recovers", async () => {
    const authorize = allowDatasetRead().mockRejectedValueOnce(
      new Error("unavailable"),
    );
    await _signInWithRun(() => {
      return [FINISHED_ROW];
    });
    _mountWatchers();
    await advanceTimers(0);
    expect(onFinished).not.toHaveBeenCalled();

    await act(async () => {
      const { scope, revision } = JobSession.getSnapshot();
      JobSession.suspend({ scope: scope!, revision });
      await JobSession.recheck();
    });
    await advanceTimers(0);

    expect(authorize).toHaveBeenCalledTimes(2);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });
});
