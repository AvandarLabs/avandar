import { QueryClient } from "@tanstack/react-query";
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

import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { refreshLocatedDataset } from "@/lib/datasetLocations/refreshLocatedDataset/refreshLocatedDataset";
import {
  allowDatasetRead,
  LOCATED_ID,
  LOCATED_KEYS,
  makeDesktopTicket,
  OTHER_WORKSPACE_ID,
  showQuery,
  signIn,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";

const JOB_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as BackgroundJob.Id;
const ALL_VIEWS = Object.keys(LOCATED_KEYS) as Array<keyof typeof LOCATED_KEYS>;

let queryClient: QueryClient;
let ticket: JobTicket;

function _refresh(jobId?: BackgroundJob.Id): Promise<void> {
  return refreshLocatedDataset(queryClient, {
    datasetId: LOCATED_ID,
    workspaceId: WORKSPACE_ID,
    ticket,
    jobId,
  });
}

function _isStale(view: keyof typeof LOCATED_KEYS): boolean | undefined {
  return queryClient.getQueryState(LOCATED_KEYS[view])?.isInvalidated;
}

async function _waitForReads(): Promise<void> {
  await vi.waitFor(() => {
    expect(queryClient.isFetching()).toBe(0);
  });
}

beforeEach(async () => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  LocationReadScope.resetForTest();
  ticket = await signIn();
});

afterEach(() => {
  queryClient.clear();
  vi.restoreAllMocks();
  JobSession.__resetForTests();
  JobTransport.__resetForTests();
  LocationReadScope.resetForTest();
});

describe("what a failed refresh leaves behind", () => {
  it.each(ALL_VIEWS)(
    "leaves %s marked stale when access cannot be checked",
    async (view) => {
      allowDatasetRead().mockRejectedValueOnce(new Error("unavailable"));
      queryClient.setQueryData(LOCATED_KEYS[view], "before the run");

      await expect(_refresh()).rejects.toThrow("unavailable");

      expect(_isStale(view)).toBe(true);
    },
  );

  it.each([
    "rows",
    "count",
    "map",
    "featureList",
    "featureCount",
    "timeExtent",
    "allowance",
  ] as const)(
    "leaves %s marked stale when the settings cannot be read again",
    async (view) => {
      allowDatasetRead();
      queryClient.setQueryData(LOCATED_KEYS[view], "before the run");
      showQuery({
        queryClient,
        queryKey: LOCATED_KEYS.settings,
        read: async () => {
          throw new Error("unavailable");
        },
      });

      await expect(_refresh()).rejects.toThrow();

      expect(_isStale(view)).toBe(true);
    },
  );
});

describe("a first read on screen when the refresh fails", () => {
  it.each(ALL_VIEWS)(
    "lets %s answer, marked stale, when access cannot be checked",
    async (view) => {
      allowDatasetRead().mockRejectedValueOnce(new Error("unavailable"));
      const late = Promise.withResolvers<string>();
      const { observer, queryFn } = showQuery({
        queryClient,
        queryKey: LOCATED_KEYS[view],
        read: () => {
          return late.promise;
        },
      });

      await expect(_refresh()).rejects.toThrow("unavailable");
      late.resolve("before the run");
      await _waitForReads();

      expect(observer.getCurrentResult().data).toBe("before the run");
      expect(queryFn).toHaveBeenCalledTimes(1);
      expect(_isStale(view)).toBe(true);
    },
  );

  it("lets found locations answer, marked stale, on the desktop", async () => {
    ticket = makeDesktopTicket();
    const late = Promise.withResolvers<string>();
    const { observer } = showQuery({
      queryClient,
      queryKey: LOCATED_KEYS.found,
      read: () => {
        return late.promise;
      },
    });

    await expect(_refresh()).rejects.toThrow();
    late.resolve("before the run");
    await _waitForReads();

    expect(observer.getCurrentResult().data).toBe("before the run");
    expect(_isStale("found")).toBe(true);
  });

  // Marking the settings or found locations stale stops their reads once the
  // app watches the cache for out-of-date location snapshots.
  it.each(["settings", "found"] as const)(
    "starts %s again when marking it stale stopped its read",
    async (view) => {
      LocationSnapshots.ensureObserved(queryClient);
      allowDatasetRead().mockRejectedValueOnce(new Error("unavailable"));
      const { observer } = showQuery({
        queryClient,
        queryKey: LOCATED_KEYS[view],
        read: () => {
          return Promise.withResolvers<string>().promise;
        },
      });

      await expect(_refresh()).rejects.toThrow("unavailable");

      expect(observer.getCurrentResult().fetchStatus).toBe("fetching");
    },
  );
});

describe("a read in flight that nobody shows", () => {
  it.each(["columns", "dataset"] as const)(
    "answers whoever waits for %s, and leaves the answer marked stale",
    async (view) => {
      allowDatasetRead();
      const late = Promise.withResolvers<string>();
      const unshownRead = queryClient.fetchQuery({
        queryKey: LOCATED_KEYS[view],
        queryFn: () => {
          return late.promise;
        },
      });

      await _refresh();
      late.resolve("before the run");

      await expect(unshownRead).resolves.toBe("before the run");
      expect(_isStale(view)).toBe(true);
    },
  );

  it("is read again when a view opened before it answered", async () => {
    allowDatasetRead();
    const late = Promise.withResolvers<string>();
    void queryClient.fetchQuery({
      queryKey: LOCATED_KEYS.columns,
      queryFn: () => {
        return late.promise;
      },
    });
    await _refresh();
    const { observer } = showQuery({
      queryClient,
      queryKey: LOCATED_KEYS.columns,
      read: async () => {
        return "after the run";
      },
    });

    late.resolve("before the run");

    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toBe("after the run");
    });
  });
});

describe("a view that keeps failing", () => {
  it.each([
    "rows",
    "count",
    "map",
    "featureList",
    "featureCount",
    "timeExtent",
    "allowance",
  ] as const)(
    "rejects every attempt while %s still shows what it read before",
    async (view) => {
      allowDatasetRead();
      const { observer } = showQuery({
        queryClient,
        queryKey: LOCATED_KEYS[view],
        read: async (readCount) => {
          if (readCount > 1) {
            throw new Error("unavailable");
          }
          return "before the run";
        },
      });
      await _waitForReads();

      await expect(_refresh(JOB_ID)).rejects.toThrow();
      await expect(_refresh(JOB_ID)).rejects.toThrow();

      expect(observer.getCurrentResult().data).toBe("before the run");
    },
  );

  it("rejects when the refresh itself made the rows fail", async () => {
    allowDatasetRead();
    const foundRead = queryClient.fetchQuery({
      queryKey: LOCATED_KEYS.found,
      queryFn: () => {
        return Promise.withResolvers<string>().promise;
      },
    });
    showQuery({
      queryClient,
      queryKey: LOCATED_KEYS.rows,
      read: async () => {
        await foundRead.catch(() => {
          throw new Error("The found locations could not be read");
        });
        return "unreachable";
      },
    });

    await expect(_refresh()).rejects.toThrow();
  });
});

describe("the map's own reads", () => {
  it.each(["featureList", "featureCount", "timeExtent"] as const)(
    "reads %s on screen again",
    async (view) => {
      allowDatasetRead();
      const { queryFn } = showQuery({
        queryClient,
        queryKey: LOCATED_KEYS[view],
      });
      await _waitForReads();

      await _refresh();

      expect(queryFn).toHaveBeenCalledTimes(2);
      expect(_isStale(view)).toBe(false);
    },
  );

  it.each(["mapLayerFeatureList", "mapLayerFeatureCount"] as const)(
    "leaves another workspace's %s alone",
    async (name) => {
      allowDatasetRead();
      const own = showQuery({
        queryClient,
        queryKey: [name, WORKSPACE_ID, "layer"],
      });
      const other = showQuery({
        queryClient,
        queryKey: [name, OTHER_WORKSPACE_ID, "layer"],
        read: async (readCount) => {
          if (readCount > 1) {
            throw new Error("unavailable");
          }
          return "read 1";
        },
      });
      const otherHiddenKey = [name, OTHER_WORKSPACE_ID, "hidden layer"];
      queryClient.setQueryData(otherHiddenKey, "kept");
      await _waitForReads();

      await expect(_refresh()).resolves.toBeUndefined();

      expect(own.queryFn).toHaveBeenCalledTimes(2);
      expect(other.queryFn).toHaveBeenCalledTimes(1);
      expect(queryClient.getQueryState(otherHiddenKey)?.isInvalidated).toBe(
        false,
      );
    },
  );
});

describe("a run that was already refreshed", () => {
  it("is not reported current to a person who lost access since", async () => {
    const authorize = allowDatasetRead();
    const { queryFn } = showQuery({
      queryClient,
      queryKey: LOCATED_KEYS.found,
    });
    await _waitForReads();
    await _refresh(JOB_ID);
    authorize.mockRejectedValue(
      new WorkspaceRelationsDeniedError({
        workspaceId: WORKSPACE_ID,
        deniedDatasetIds: [LOCATED_ID],
      }),
    );

    await expect(_refresh(JOB_ID)).rejects.toThrow(
      WorkspaceRelationsDeniedError,
    );

    expect(queryFn).toHaveBeenCalledTimes(2);
  });
});
