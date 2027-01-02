/**
 * Loads the app's pages one after another over one browser's storage: the
 * real provider, persister and query options, the real hooks that read rows,
 * and a new query client for each page. Only the query session is stubbed.
 */
import { del, get } from "idb-keyval";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "fake-indexeddb/auto";

const { runQueryMock } = vi.hoisted(() => {
  return { runQueryMock: vi.fn() };
});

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

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      getSpatialAvailability: () => {
        return "available";
      },
      subscribeSpatialAvailability: () => {
        return vi.fn();
      },
    },
  };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

import { loadAppPage } from "@/components/providers/AvandarQueryClientProvider/loadAppPage.fixtures";
import { refreshLocatedDataset } from "@/lib/datasetLocations/refreshLocatedDataset/refreshLocatedDataset";
import { cleanup, render, screen, waitFor } from "@/test-utils";
import {
  allowDatasetRead,
  LOCATED_ID,
  OWNER_ID,
  signIn,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import type { User } from "$/models/User/User";
import type {
  AppPage,
  UseLatitude,
  ViewName,
} from "@/components/providers/AvandarQueryClientProvider/loadAppPage.fixtures";
import type { ReactNode } from "react";

const SAVED_CACHE_KEY = "avandar-react-query-cache";
const OTHER_USER_ID = "66666666-6666-4666-8666-666666666666" as User.Id;
const FOUND_LATITUDE = "40.25";

const VIEW_NAMES = [
  "preview",
  "columnSummary",
  "mapLayer",
  "explorer",
] as const satisfies readonly ViewName[];

let isLocated = false;
let isOnline = true;

function _makeQueryResult(data: ReadonlyArray<Record<string, unknown>>) {
  return { id: "result", columns: [], data, numRows: data.length };
}

/** Answers each statement the views send from a dataset of one row. */
function _answerSql({ rawSql }: Readonly<{ rawSql: string }>) {
  if (rawSql.includes("source_row_count")) {
    return _makeQueryResult([
      {
        source_row_count: 1,
        mappable_row_count: 1,
        drop_null_coordinate: 0,
        drop_non_numeric_coordinate: 0,
        drop_out_of_range: 0,
        drop_suspected_lat_lng_swap: 0,
        drop_null_island: 0,
      },
    ]);
  }
  if (rawSql.includes("max_count")) {
    return _makeQueryResult([{ max_count: 1 }]);
  }
  if (rawSql.includes("HAVING COUNT")) {
    return _makeQueryResult(isLocated ? [{ value: FOUND_LATITUDE }] : []);
  }
  if (rawSql.includes("as count")) {
    return _makeQueryResult([{ count: 1 }]);
  }
  return _makeQueryResult([{ latitude: isLocated ? FOUND_LATITUDE : null }]);
}

/** Shows what a view reads: the latitude, "blank", "loading" or "failed". */
function Latitude({
  useLatitude,
}: Readonly<{ useLatitude: UseLatitude }>): ReactNode {
  const { latitude, isLoading, error } = useLatitude();
  if (isLoading) {
    return <p>loading</p>;
  }
  return <p>{error ? "failed" : String(latitude ?? "blank")}</p>;
}

/** Shows `viewName` on `page`, or the app with no view open yet. */
function _openView(
  options: Readonly<{ page: AppPage; viewName?: ViewName; userId?: User.Id }>,
) {
  const { page, viewName, userId = OWNER_ID } = options;
  const makeApp = (shownName: ViewName | undefined) => {
    return (
      <page.Provider userId={userId}>
        {shownName === undefined ? (
          <p>no view</p>
        ) : (
          <Latitude useLatitude={page.views[shownName]} />
        )}
      </page.Provider>
    );
  };
  const app = render(makeApp(viewName));
  return {
    show: (nextName: ViewName) => {
      app.rerender(makeApp(nextName));
    },
  };
}

/** Ends the page at once: a write it has not started is never made. */
function _closePage(): void {
  cleanup();
  vi.clearAllTimers();
}

/** Opens the next page with no view on it, until the cache is restored. */
async function _openNextPageWithoutView() {
  const page = await loadAppPage();
  const app = _openView({ page });
  await waitFor(() => {
    expect(page.queryClient.getQueryCache().getAll()).toHaveLength(1);
  });
  return app;
}

async function _readSavedCache(): Promise<string> {
  return (await get<string>(SAVED_CACHE_KEY)) ?? "";
}

/** Opens a view before any location is found, until its answer is saved. */
async function _openViewBeforeRun(viewName: ViewName): Promise<{
  page: AppPage;
  callsPerRead: number;
}> {
  const page = await loadAppPage();
  _openView({ page, viewName });
  await screen.findByText("blank");
  await waitFor(async () => {
    expect(await _readSavedCache()).toContain('"status":"success"');
  });
  const callsPerRead = runQueryMock.mock.calls.length;
  runQueryMock.mockClear();
  return { page, callsPerRead };
}

beforeEach(async () => {
  // A closed page's timers must stop with it. Real time still drives the rest.
  vi.useFakeTimers({
    shouldAdvanceTime: true,
    toFake: ["setTimeout", "clearTimeout"],
  });
  await del(SAVED_CACHE_KEY);
  isLocated = false;
  isOnline = true;
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => {
    return isOnline;
  });
  runQueryMock.mockReset().mockImplementation(async (options) => {
    return _answerSql(options);
  });
});

afterEach(() => {
  _closePage();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("a page loaded after locations were found", () => {
  it.each(VIEW_NAMES)(
    "reads %s once more when it loads before the located rows were saved",
    async (viewName) => {
      const { page, callsPerRead } = await _openViewBeforeRun(viewName);
      const savedBeforeRun = await _readSavedCache();
      const ticket = await signIn();
      allowDatasetRead();
      isLocated = true;
      await refreshLocatedDataset(page.queryClient, {
        datasetId: LOCATED_ID,
        workspaceId: WORKSPACE_ID,
        ticket,
      });
      await screen.findByText(FOUND_LATITUDE);
      _closePage();
      expect(await _readSavedCache()).toBe(savedBeforeRun);
      runQueryMock.mockClear();

      _openView({ page: await loadAppPage(), viewName });

      expect(await screen.findByText(FOUND_LATITUDE)).toBeDefined();
      expect(runQueryMock).toHaveBeenCalledTimes(callsPerRead);
    },
  );

  it.each(VIEW_NAMES)(
    "reads %s once more when the run finished with no page open",
    async (viewName) => {
      const { callsPerRead } = await _openViewBeforeRun(viewName);
      _closePage();
      isLocated = true;

      _openView({ page: await loadAppPage(), viewName });

      expect(await screen.findByText(FOUND_LATITUDE)).toBeDefined();
      expect(runQueryMock).toHaveBeenCalledTimes(callsPerRead);
    },
  );
});

describe("a page that is offline", () => {
  it.each([...VIEW_NAMES, "unrelatedPreview"] as const)(
    "shows the saved answer of %s without reading it",
    async (viewName) => {
      await _openViewBeforeRun(viewName);
      _closePage();
      isOnline = false;
      runQueryMock.mockRejectedValue(new Error("offline"));

      _openView({ page: await loadAppPage(), viewName });

      expect(await screen.findByText("blank")).toBeDefined();
      expect(runQueryMock).not.toHaveBeenCalled();
    },
  );

  it.each(VIEW_NAMES)(
    "shows the saved answer of %s when the connection drops after it loads",
    async (viewName) => {
      await _openViewBeforeRun(viewName);
      _closePage();
      const app = await _openNextPageWithoutView();
      isOnline = false;
      runQueryMock.mockRejectedValue(new Error("offline"));

      app.show(viewName);

      expect(await screen.findByText("blank")).toBeDefined();
      expect(runQueryMock).not.toHaveBeenCalled();
    },
  );

  it.each(VIEW_NAMES)(
    "reads %s once more when it is shown after the connection returns",
    async (viewName) => {
      const { callsPerRead } = await _openViewBeforeRun(viewName);
      _closePage();
      isLocated = true;
      isOnline = false;
      const app = await _openNextPageWithoutView();
      isOnline = true;

      app.show(viewName);

      expect(await screen.findByText(FOUND_LATITUDE)).toBeDefined();
      expect(runQueryMock).toHaveBeenCalledTimes(callsPerRead);
    },
  );
});

describe("a page opened by someone else", () => {
  it("shows none of the rows saved for the person before", async () => {
    await _openViewBeforeRun("preview");
    _closePage();
    isOnline = false;
    runQueryMock.mockRejectedValue(new Error("offline"));

    _openView({
      page: await loadAppPage(),
      viewName: "preview",
      userId: OTHER_USER_ID,
    });

    expect(await screen.findByText("failed")).toBeDefined();
  });
});
