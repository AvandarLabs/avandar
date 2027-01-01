/** What a dataset page still does for a run after the person left the page. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  advanceTimers,
  JOB_1_ID,
  makeJobRow,
  makeRunningRow,
  resetAllJobTestSingletons,
} from "@/hooks/jobs/useBackgroundJob/__tests__/useBackgroundJob.fixtures";
import { act, fireEvent, render, screen } from "@/test-utils";
import { ACTIONS_MENU_TEST_DATASET } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/__tests__/DatasetActionsMenu.fixtures";
import { DatasetMetaHeaderActions } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaHeaderActions";
import {
  allowDatasetRead,
  LOCATED_ID,
  LOCATED_KEYS,
  OWNER_ID,
  showQuery,
  signIn,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import { StartedLocationsRunStore } from "@/views/DataManagerApp/FindLocationsModal/StartedLocationsRunStore/StartedLocationsRunStore";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { User } from "$/models/User/User";

const OTHER_USER_ID = "66666666-6666-4666-8666-666666666666" as User.Id;

const LOCATED_DATASET = {
  ...ACTIONS_MENU_TEST_DATASET,
  id: LOCATED_ID,
  workspaceId: WORKSPACE_ID,
};

const RUNNING_ROW = makeRunningRow({ workspace_id: WORKSPACE_ID });
const FINISHED_ROW = makeJobRow({
  status: "succeeded",
  workspace_id: WORKSPACE_ID,
  result: { foundCount: 3, notFoundCount: 1 },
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

vi.mock("@/hooks/permissions/useUserAppRoles/useUserAppRoles", () => {
  return {
    useUserAppRoles: () => {
      return [undefined, false];
    },
  };
});

// The menu itself has its own tests. Here it only starts the run.
vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetActionsMenu",
  () => {
    return {
      DatasetActionsMenu: (props: {
        onLocationsRunStarted: (jobId: BackgroundJob.Id) => void;
      }) => {
        return (
          <button
            type="button"
            onClick={() => {
              props.onLocationsRunStarted(JOB_1_ID);
            }}
          >
            Start a run
          </button>
        );
      },
    };
  },
);

let queryClient: QueryClient;
let jobRow: BackgroundJob.T<"DBRead">;

function _signIn(userId: User.Id): Promise<void> {
  const request = vi.fn<typeof fetch>(async () => {
    return new Response(JSON.stringify([jobRow]), { status: 200 });
  });
  return act(async () => {
    await signIn(userId, request);
  });
}

/** Opens the page of the located dataset. Returns how to leave it. */
function _openDatasetPage(): () => void {
  const { unmount } = render(
    <QueryClientProvider client={queryClient}>
      <DatasetMetaHeaderActions
        dataset={LOCATED_DATASET}
        cloudSync={undefined}
      />
    </QueryClientProvider>,
  );
  return unmount;
}

/** A view of the found locations that stays open beside the dataset page. */
function _showFoundLocations() {
  return showQuery({ queryClient, queryKey: LOCATED_KEYS.found });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  resetAllJobTestSingletons();
  LocationReadScope.resetForTest();
  StartedLocationsRunStore.resetForTests();
  queryClient = new QueryClient();
  jobRow = RUNNING_ROW;
});

afterEach(() => {
  resetAllJobTestSingletons();
  queryClient.clear();
  vi.restoreAllMocks();
  LocationReadScope.resetForTest();
  vi.useRealTimers();
});

describe("a run started from the dataset page", () => {
  it("shows the new locations once the run ends", async () => {
    allowDatasetRead();
    await _signIn(OWNER_ID);
    const { observer } = _showFoundLocations();
    _openDatasetPage();
    fireEvent.click(screen.getByRole("button", { name: "Start a run" }));
    await advanceTimers(2_000);
    expect(observer.getCurrentResult().data).toBe("read 1");

    jobRow = FINISHED_ROW;
    await advanceTimers(5_000);

    expect(observer.getCurrentResult().data).toBe("read 2");
  });

  it("shows the new locations when the person returns after a failed refresh", async () => {
    const authorize = allowDatasetRead();
    await _signIn(OWNER_ID);
    const { observer } = _showFoundLocations();
    const leavePage = _openDatasetPage();
    fireEvent.click(screen.getByRole("button", { name: "Start a run" }));
    await advanceTimers(2_000);
    authorize.mockRejectedValue(new Error("Made-up outage"));
    jobRow = FINISHED_ROW;
    await advanceTimers(5_000);
    expect(observer.getCurrentResult().data).toBe("read 1");
    leavePage();
    authorize.mockRestore();
    allowDatasetRead();

    _openDatasetPage();
    await advanceTimers(5_000);

    expect(observer.getCurrentResult().data).toBe("read 2");
  });

  it("stops following the run once its locations show", async () => {
    const authorize = allowDatasetRead();
    await _signIn(OWNER_ID);
    const leavePage = _openDatasetPage();
    fireEvent.click(screen.getByRole("button", { name: "Start a run" }));
    jobRow = FINISHED_ROW;
    await advanceTimers(5_000);
    leavePage();
    authorize.mockClear();

    _openDatasetPage();
    await advanceTimers(5_000);

    expect(authorize).not.toHaveBeenCalled();
  });

  it("is not followed for the next person who signs in", async () => {
    const authorize = allowDatasetRead();
    await _signIn(OWNER_ID);
    const leavePage = _openDatasetPage();
    fireEvent.click(screen.getByRole("button", { name: "Start a run" }));
    await advanceTimers(2_000);
    leavePage();
    await _signIn(OTHER_USER_ID);
    authorize.mockClear();
    jobRow = FINISHED_ROW;

    _openDatasetPage();
    await advanceTimers(5_000);

    expect(authorize).not.toHaveBeenCalled();
  });
});
