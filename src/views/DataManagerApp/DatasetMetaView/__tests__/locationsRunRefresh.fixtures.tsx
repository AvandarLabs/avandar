/**
 * Mocks, setup and actions shared by the `locationsRunRefresh` tests: one
 * dataset page whose header watches runs, and whose menu and Locations section
 * start them. The job session, the watcher, the store and the refresh are real.
 */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  JOB_1_ID,
  JOB_2_ID,
  makeJobRow,
  makeRunningRow,
  resetAllJobTestSingletons,
} from "@/hooks/jobs/useBackgroundJob/__tests__/useBackgroundJob.fixtures";
import { act, fireEvent, render, renderHook, screen } from "@/test-utils";
import { ACTIONS_MENU_TEST_DATASET } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/__tests__/DatasetActionsMenu.fixtures";
import { DatasetLocationsSection } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSection";
import { DatasetMetaHeaderActions } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaHeaderActions";
import {
  LOCATED_ID,
  LOCATED_KEYS,
  showQuery,
  signIn,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import { StartedLocationsRunStore } from "@/views/DataManagerApp/FindLocationsModal/StartedLocationsRunStore/StartedLocationsRunStore";
import { useStartedLocationsRun } from "@/views/DataManagerApp/FindLocationsModal/StartedLocationsRunStore/useStartedLocationsRun";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { User } from "$/models/User/User";
import type { OpenFindLocationsModalOptions } from "@/views/DataManagerApp/FindLocationsModal/openFindLocationsModal";

const LOCATED_DATASET = {
  ...ACTIONS_MENU_TEST_DATASET,
  id: LOCATED_ID,
  workspaceId: WORKSPACE_ID,
};

/** A run that is under way, as the server has it. */
export const RUNNING_ROW = makeRunningRow({ workspace_id: WORKSPACE_ID });
/** The same run once it found locations. */
export const FINISHED_ROW = makeJobRow({
  status: "succeeded",
  workspace_id: WORKSPACE_ID,
  result: { foundCount: 3, notFoundCount: 1 },
});

/** What the last opened Find locations window calls once its run started. */
const { openWindow } = vi.hoisted(() => {
  return {
    openWindow: {
      onRunStarted: undefined as
        | ((jobId: BackgroundJob.Id) => void)
        | undefined,
    },
  };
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

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "44444444-4444-4444-8444-444444444444" };
    },
  };
});

vi.mock("@/hooks/datasets/useCanEditDataset/useCanEditDataset", () => {
  return {
    useCanEditDataset: () => {
      return { canEdit: true, isLoading: false };
    },
  };
});

vi.mock(
  "@/views/DataManagerApp/FindLocationsModal/openFindLocationsModal",
  () => {
    return {
      openFindLocationsModal: (options: OpenFindLocationsModalOptions) => {
        openWindow.onRunStarted = options.onRunStarted;
      },
    };
  },
);

// The queries a run refreshes hold made-up text here, which no section reads.
vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/useDatasetLocationsData",
  () => {
    return {
      useDatasetLocationsData: () => {
        return {
          status: "ready",
          summary: {
            matchCounts: [{ match: "address", count: 2 }],
            addressCount: 2,
            addressColumnNames: ["Street address"],
            missingAddressColumnCount: 0,
            countryName: "Peru",
            setUpByName: undefined,
            setUpAt: new Date(0),
          },
        };
      },
    };
  },
);

vi.mock(
  "@/hooks/datasets/useMissingLocationCount/useMissingLocationCount",
  () => {
    return {
      useLocationCount: () => {
        return { missingAddressCount: 37, isLoading: false, hasFailed: false };
      },
    };
  },
);

// The menu itself has its own tests. Here it only starts the run.
vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetActionsMenu",
  () => {
    return {
      DatasetActionsMenu: (props: {
        onLocationsRunStarted: (jobId: BackgroundJob.Id) => void;
      }) => {
        return (
          <>
            <button
              type="button"
              onClick={() => {
                props.onLocationsRunStarted(JOB_1_ID);
              }}
            >
              Start a run
            </button>
            <button
              type="button"
              onClick={() => {
                openWindow.onRunStarted = props.onLocationsRunStarted;
              }}
            >
              Open the window
            </button>
          </>
        );
      },
    };
  },
);

/** The client of the page, and the runs the server has. Set per test. */
export const runTest: {
  queryClient: QueryClient;
  jobRow: BackgroundJob.T<"DBRead">;
  /** A second run, for the tests that start one. */
  otherJobRow: BackgroundJob.T<"DBRead"> | undefined;
} = {
  /** The page's query client. */
  queryClient: new QueryClient(),
  /** The first run, as the server has it. */
  jobRow: RUNNING_ROW,
  otherJobRow: undefined,
};

/** Signs a person in, with the runs of `runTest` on their server. */
export function signInToPage(userId: User.Id): Promise<void> {
  const request = vi.fn<typeof fetch>(async (input) => {
    const url = input instanceof Request ? input.url : String(input);
    const isOtherJobAsked = url.includes(JOB_2_ID);
    const row = isOtherJobAsked ? runTest.otherJobRow : runTest.jobRow;
    return new Response(JSON.stringify(row === undefined ? [] : [row]), {
      status: 200,
    });
  });
  return act(async () => {
    await signIn(userId, request);
  });
}

/** Opens the page of the located dataset. Returns how to leave it. */
export function openDatasetPage(): () => void {
  const { unmount } = render(
    <QueryClientProvider client={runTest.queryClient}>
      <DatasetMetaHeaderActions
        dataset={LOCATED_DATASET}
        cloudSync={undefined}
      />
      <DatasetLocationsSection datasetId={LOCATED_ID} />
    </QueryClientProvider>,
  );
  return unmount;
}

/** Opens Find locations from the page's Locations section. */
export async function openWindowFromSection(): Promise<void> {
  fireEvent.click(
    screen.getByRole("button", { name: "Find 37 new locations" }),
  );
  await act(async () => {
    await vi.dynamicImportSettled();
  });
}

/** Ends the last opened window as it does once the server took a run. */
export function reportStartedRun(jobId: BackgroundJob.Id = JOB_1_ID): void {
  act(() => {
    openWindow.onRunStarted?.(jobId);
  });
}

/** The run that the page of the located dataset follows now, if any. */
export function getFollowedJobId(): BackgroundJob.Id | undefined {
  const { result, unmount } = renderHook(() => {
    return useStartedLocationsRun(LOCATED_ID);
  });
  const { jobId } = result.current;
  unmount();
  return jobId;
}

/** A view of the found locations that stays open beside the dataset page. */
export function showFoundLocations(): ReturnType<typeof showQuery> {
  return showQuery({
    queryClient: runTest.queryClient,
    queryKey: LOCATED_KEYS.found,
  });
}

/** Starts each test signed out, with one run under way on the server. */
export function setUpRunTest(): void {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  resetAllJobTestSingletons();
  LocationReadScope.resetForTest();
  StartedLocationsRunStore.resetForTests();
  runTest.queryClient = new QueryClient();
  runTest.jobRow = RUNNING_ROW;
  runTest.otherJobRow = undefined;
  openWindow.onRunStarted = undefined;
}

/** Ends the session and forgets everything a test started. */
export function tearDownRunTest(): void {
  resetAllJobTestSingletons();
  runTest.queryClient.clear();
  vi.restoreAllMocks();
  LocationReadScope.resetForTest();
  vi.useRealTimers();
}
