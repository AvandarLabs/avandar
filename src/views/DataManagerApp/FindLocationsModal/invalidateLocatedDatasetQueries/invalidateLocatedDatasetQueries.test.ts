import { where } from "@avandar/utils";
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
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  allowDatasetRead,
  DATASET_LIST_KEY,
  getJobTicket,
  LOCATED_ID,
  LOCATED_KEYS,
  makeReadTicket,
  OTHER_ID,
  OTHER_WORKSPACE_ID,
  OWNER_ID,
  showQuery,
  signIn,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import { invalidateLocatedDatasetQueries } from "@/views/DataManagerApp/FindLocationsModal/invalidateLocatedDatasetQueries/invalidateLocatedDatasetQueries";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { User } from "$/models/User/User";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";

const JOB_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as BackgroundJob.Id;
const OTHER_USER_ID = "66666666-6666-4666-8666-666666666666" as User.Id;
const METADATA_VIEWS = ["settings", "found", "columns", "dataset"] as const;
const ALL_VIEWS = Object.keys(LOCATED_KEYS) as Array<keyof typeof LOCATED_KEYS>;

let queryClient: QueryClient;
let ticket: JobTicket;

function _refresh(jobId?: BackgroundJob.Id): Promise<void> {
  return invalidateLocatedDatasetQueries(queryClient, {
    datasetId: LOCATED_ID,
    workspaceId: WORKSPACE_ID,
    ticket,
    jobId,
  });
}

/** Shows `views`, each already read once. */
async function _showReadViews(views: ReadonlyArray<keyof typeof LOCATED_KEYS>) {
  const shown = views.map((view) => {
    return showQuery({ queryClient, queryKey: LOCATED_KEYS[view] });
  });
  await vi.waitFor(() => {
    expect(queryClient.isFetching()).toBe(0);
  });
  return shown;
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

describe("what a refresh re-reads", () => {
  it("re-reads every view that shows the dataset's locations or rows", async () => {
    allowDatasetRead();
    const shown = await _showReadViews(ALL_VIEWS);

    await _refresh();

    shown.forEach(({ observer }) => {
      expect(observer.getCurrentResult()).toMatchObject({ data: "read 2" });
    });
  });

  it.each(ALL_VIEWS)(
    "starts a first read of %s again, ignoring its late answer",
    async (view) => {
      allowDatasetRead();
      const late = Promise.withResolvers<string>();
      const { observer } = showQuery({
        queryClient,
        queryKey: LOCATED_KEYS[view],
        read: async (readCount) => {
          return readCount === 1 ? await late.promise : "after the run";
        },
      });

      await _refresh();
      late.resolve("before the run");
      await late.promise;

      expect(observer.getCurrentResult()).toMatchObject({
        data: "after the run",
        fetchStatus: "idle",
      });
    },
  );

  it("does not keep the late answer of a row read nobody shows any more", async () => {
    allowDatasetRead();
    const late = Promise.withResolvers<string>();
    const unshownRead = queryClient.fetchQuery({
      queryKey: LOCATED_KEYS.rows,
      queryFn: () => {
        return late.promise;
      },
    });
    const outcome = expect(unshownRead).rejects.toThrow();

    await _refresh();
    late.resolve("before the run");
    await outcome;

    expect(queryClient.getQueryData(LOCATED_KEYS.rows)).toBeUndefined();
  });

  it("marks a column list that names the dataset among others stale", async () => {
    allowDatasetRead();
    const shared = DatasetColumnClient.QueryKeys.getAll(
      where("dataset_id", "in", [OTHER_ID, LOCATED_ID]),
    );
    const everyColumn = DatasetColumnClient.QueryKeys.getAll();
    const other = DatasetColumnClient.QueryKeys.getAll(
      where("dataset_id", "eq", OTHER_ID),
    );
    [shared, everyColumn, other].forEach((queryKey) => {
      queryClient.setQueryData(queryKey, []);
    });

    await _refresh();

    expect(queryClient.getQueryState(shared)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(everyColumn)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(other)?.isInvalidated).toBe(false);
  });

  it("leaves a map of another workspace alone", async () => {
    allowDatasetRead();
    const { queryFn } = showQuery({
      queryClient,
      queryKey: [OTHER_WORKSPACE_ID, "mapLayerData", "layer"],
    });

    await _refresh();

    expect(queryFn).toHaveBeenCalledTimes(1);
  });
});

describe("who a refresh reads for", () => {
  it("asks for a live answer about access before it reads the dataset", async () => {
    queryClient.setQueryData(DATASET_LIST_KEY, []);
    const shown = await _showReadViews(ALL_VIEWS);
    const authorize = allowDatasetRead().mockImplementation(async () => {
      expect(queryClient.getQueryState(DATASET_LIST_KEY)?.isInvalidated).toBe(
        true,
      );
      shown.forEach(({ queryFn }) => {
        expect(queryFn).toHaveBeenCalledTimes(1);
      });
      return makeReadTicket();
    });

    await _refresh();

    expect(authorize).toHaveBeenCalledWith({
      workspaceId: WORKSPACE_ID,
      datasetId: LOCATED_ID,
    });
  });

  it("reads nothing for a person who lost access to the dataset", async () => {
    allowDatasetRead().mockRejectedValue(
      new WorkspaceRelationsDeniedError({
        workspaceId: WORKSPACE_ID,
        deniedDatasetIds: [LOCATED_ID],
      }),
    );
    const shown = await _showReadViews(ALL_VIEWS);

    await expect(_refresh()).rejects.toThrow(WorkspaceRelationsDeniedError);

    shown.forEach(({ queryFn }) => {
      expect(queryFn).toHaveBeenCalledTimes(1);
    });
  });

  it("stops when access ends while it reads", async () => {
    allowDatasetRead();
    const { queryFn: readRows } = showQuery({
      queryClient,
      queryKey: LOCATED_KEYS.rows,
    });
    showQuery({
      queryClient,
      queryKey: LOCATED_KEYS.settings,
      read: async (readCount) => {
        if (readCount === 2) {
          LocationReadScope.revoke(LOCATED_ID);
        }
        return "settings";
      },
    });
    await vi.waitFor(() => {
      expect(queryClient.isFetching()).toBe(0);
    });

    await expect(_refresh()).rejects.toThrow();

    expect(readRows).toHaveBeenCalledTimes(1);
  });

  it("touches nothing for a session that already ended", async () => {
    const authorize = allowDatasetRead();
    queryClient.setQueryData(LOCATED_KEYS.found, []);
    await signIn(OTHER_USER_ID);

    await expect(_refresh()).rejects.toThrow();

    expect(authorize).not.toHaveBeenCalled();
    expect(queryClient.getQueryState(LOCATED_KEYS.found)?.isInvalidated).toBe(
      false,
    );
  });

  it("reads nothing after another person signs in", async () => {
    allowDatasetRead().mockImplementation(async () => {
      const readTicket = makeReadTicket();
      await signIn(OTHER_USER_ID);
      return readTicket;
    });
    const shown = await _showReadViews(ALL_VIEWS);

    await expect(_refresh()).rejects.toThrow();

    shown.forEach(({ queryFn }) => {
      expect(queryFn).toHaveBeenCalledTimes(1);
    });
  });

  it("marks the dataset stale on the desktop, whose own copy it cannot update", async () => {
    const authorize = allowDatasetRead();
    const shown = await _showReadViews(METADATA_VIEWS);
    vi.spyOn(JobSession, "isCurrent").mockReturnValue(true);
    ticket = {
      scope: {
        platform: "desktop",
        userId: OWNER_ID,
        generation: 1,
        mainGeneration: 1,
      },
      revision: 1,
    };

    await expect(_refresh()).rejects.toThrow();

    expect(authorize).not.toHaveBeenCalled();
    shown.forEach(({ observer, queryFn }) => {
      expect(queryFn).toHaveBeenCalledTimes(1);
      expect(observer.getCurrentQuery().state.isInvalidated).toBe(true);
    });
  });
});

describe("a refresh that fails", () => {
  it.each(ALL_VIEWS)("rejects when %s cannot be read again", async (view) => {
    allowDatasetRead();
    showQuery({
      queryClient,
      queryKey: LOCATED_KEYS[view],
      read: async (readCount) => {
        if (readCount === 2) {
          throw new Error("unavailable");
        }
        return "before the run";
      },
    });
    await vi.waitFor(() => {
      expect(queryClient.isFetching()).toBe(0);
    });

    await expect(_refresh()).rejects.toThrow();
  });

  it.each(["rows", "map"] as const)(
    "does not wait on %s that already failed before the run",
    async (view) => {
      allowDatasetRead();
      showQuery({
        queryClient,
        queryKey: LOCATED_KEYS[view],
        read: async () => {
          throw new Error("no such column");
        },
      });
      await vi.waitFor(() => {
        expect(queryClient.isFetching()).toBe(0);
      });

      await expect(_refresh()).resolves.toBeUndefined();
    },
  );
});

describe("one refresh per finished run", () => {
  it("shares one refresh between everyone who watched the run", async () => {
    const authorize = allowDatasetRead();

    await Promise.all([
      _refresh(JOB_ID),
      _refresh(JOB_ID.toUpperCase() as BackgroundJob.Id),
    ]);
    await _refresh(JOB_ID);

    expect(authorize).toHaveBeenCalledTimes(1);
  });

  it("refreshes again after every saved edit, which names no run", async () => {
    const authorize = allowDatasetRead();

    await _refresh();
    await _refresh();

    expect(authorize).toHaveBeenCalledTimes(2);
  });

  it("refreshes again after a failure", async () => {
    const authorize = allowDatasetRead().mockRejectedValueOnce(
      new Error("unavailable"),
    );

    await expect(_refresh(JOB_ID)).rejects.toThrow();
    await expect(_refresh(JOB_ID)).resolves.toBeUndefined();

    expect(authorize).toHaveBeenCalledTimes(2);
  });

  it("does not join a refresh that an earlier session started", async () => {
    const neverAnswered = Promise.withResolvers<never>();
    const authorize = allowDatasetRead().mockReturnValueOnce(
      neverAnswered.promise,
    );
    void _refresh(JOB_ID).catch(() => {});
    await vi.waitFor(() => {
      expect(authorize).toHaveBeenCalledTimes(1);
    });
    const earlier = ticket;
    JobSession.suspend(earlier);
    await JobSession.recheck();
    ticket = getJobTicket();
    expect(ticket.scope).toEqual(earlier.scope);
    expect(ticket.revision).not.toBe(earlier.revision);

    await _refresh(JOB_ID);

    expect(authorize).toHaveBeenCalledTimes(2);
  });
});
