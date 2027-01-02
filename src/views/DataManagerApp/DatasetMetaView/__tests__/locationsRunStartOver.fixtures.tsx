/**
 * A dataset page with a real Find locations window over it, for the tests of
 * runs started after the window's session ended. The test file mocks the
 * window's services and everything on the page a run does not touch.
 */
import { where } from "@avandar/utils";
import { ModalsProvider } from "@mantine/modals";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { expect, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  advanceTimers,
  makeJobRow,
} from "@/hooks/jobs/useBackgroundJob/__tests__/useBackgroundJob.fixtures";
import { useBackgroundJob } from "@/hooks/jobs/useBackgroundJob/useBackgroundJob";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@/test-utils";
import { ACTIONS_MENU_TEST_DATASET } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/__tests__/DatasetActionsMenu.fixtures";
import { DatasetLocationsSection } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSection";
import { DatasetMetaHeaderActions } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaHeaderActions";
import {
  TEST_DATASET_ID,
  TEST_USER_ID,
  TEST_WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  makeSavedSettingsQuery,
  TEST_QUERY_CLIENT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import {
  getJobTicket,
  showQuery,
  signInForJobs,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import { openFindLocationsModal } from "@/views/DataManagerApp/FindLocationsModal/openFindLocationsModal";
import { useStartedLocationsRun } from "@/views/DataManagerApp/FindLocationsModal/StartedLocationsRunStore/useStartedLocationsRun";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { User } from "$/models/User/User";
import type { FindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { ReactNode } from "react";
import type { Mock } from "vitest";

const TEST_PAGE_DATASET = {
  ...ACTIONS_MENU_TEST_DATASET,
  id: TEST_DATASET_ID,
  workspaceId: TEST_WORKSPACE_ID,
};

type ServerRuns = {
  firstId: BackgroundJob.Id;
  secondId: BackgroundJob.Id;

  /** How both runs stand. */
  status: BackgroundJob.Status;

  /** The run each read asked for, oldest first. */
  reads: BackgroundJob.Id[];
};

function _makeServerRuns(): ServerRuns {
  return { firstId: uuid(), secondId: uuid(), status: "running", reads: [] };
}

/**
 * The runs the server accepts. Every test needs its own, because one run is
 * refreshed only once in a tab.
 */
export const serverRuns: ServerRuns = _makeServerRuns();

/** Gives the next test two runs that are under way. */
export function resetServerRuns(): void {
  Object.assign(serverRuns, _makeServerRuns());
}

/** Answers a read of either run as the server has it now. */
async function _answerJobRequest(
  input: Parameters<typeof fetch>[0],
): Promise<Response> {
  const url = input instanceof Request ? input.url : String(input);
  const { firstId, reads, secondId } = serverRuns;
  const id = url.includes(secondId) ? secondId : firstId;
  if (url.includes("background_jobs")) {
    reads.push(id);
  }
  const row = makeJobRow({
    id,
    created_by: TEST_USER_ID as User.Id,
    dataset_id: TEST_DATASET_ID,
    workspace_id: TEST_WORKSPACE_ID,
    status: serverRuns.status,
  });
  return new Response(JSON.stringify([row]), { status: 200 });
}

/** Moves on to just after the next read of a run, and forgets the reads. */
export async function advanceToNextRead(): Promise<void> {
  serverRuns.reads.length = 0;
  for (let waitedMs = 0; waitedMs < 5_000; waitedMs += 100) {
    await advanceTimers(100);
    if (serverRuns.reads.length > 0) {
      break;
    }
  }
  expect(serverRuns.reads).toHaveLength(1);
  serverRuns.reads.length = 0;
}

/** Signs the test person in for background jobs. */
function _signInForTestRuns(): Promise<unknown> {
  return signInForJobs(
    TEST_USER_ID as User.Id,
    vi.fn<typeof fetch>(_answerJobRequest),
  );
}

/** Signs the test person in everywhere, with access to the test dataset. */
export async function signInToTestPage(): Promise<void> {
  makeSavedSettingsQuery(null);
  await _signInForTestRuns();
  vi.spyOn(LocationReadScope, "authorizeDatasetRead").mockImplementation(
    async () => {
      return LocationReadScope.capture({
        userId: TEST_USER_ID as User.Id,
        workspaceId: TEST_WORKSPACE_ID,
        datasetId: TEST_DATASET_ID,
        platform: "web",
      });
    },
  );
}

/**
 * Names the run that the page of the test dataset follows, and opens a window
 * whose listener takes only the run's ID.
 */
function FollowedRun(): ReactNode {
  const { jobId, onRunStarted } = useStartedLocationsRun(TEST_DATASET_ID);
  return (
    <>
      <output aria-label="Followed run">{jobId}</output>
      <button
        type="button"
        onClick={() => {
          openFindLocationsModal({
            datasetId: TEST_DATASET_ID,
            initialStep: "confirm",
            onRunStarted: (startedJobId) => {
              onRunStarted(startedJobId);
            },
          });
        }}
      >
        Open for an ID-only listener
      </button>
    </>
  );
}

/** Has the app's shell discover a run, as it does outside the dataset page. */
export function discoverInShell(jobId: BackgroundJob.Id): void {
  renderHook(
    () => {
      return useBackgroundJob(jobId);
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => {
        return (
          <QueryClientProvider client={TEST_QUERY_CLIENT}>
            {children}
          </QueryClientProvider>
        );
      },
    },
  );
}

/**
 * Opens the dataset page beside a view of the dataset's columns, which a run
 * adds to. Returns that view.
 */
export function openTestPage(): ReturnType<typeof showQuery> {
  const shownColumns = showQuery({
    queryClient: TEST_QUERY_CLIENT,
    queryKey: DatasetColumnClient.QueryKeys.getAll(
      where("dataset_id", "eq", TEST_DATASET_ID),
    ),
  });
  render(
    <StrictMode>
      <QueryClientProvider client={TEST_QUERY_CLIENT}>
        <ModalsProvider modalProps={{ transitionProps: { duration: 0 } }}>
          <DatasetMetaHeaderActions
            dataset={TEST_PAGE_DATASET}
            cloudSync={undefined}
          />
          <DatasetLocationsSection datasetId={TEST_DATASET_ID} />
          <FollowedRun />
        </ModalsProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
  return shownColumns;
}

async function _waitForCheckPage(): Promise<void> {
  await screen.findByRole("heading", { name: "Check what will be sent" });
}

async function _goFromSetupToCheckPage(): Promise<void> {
  await screen.findByRole("heading", {
    name: "Which columns hold the address?",
  });
  fireEvent.click(await screen.findByRole("button", { name: "Next" }));
  await _waitForCheckPage();
}

/** Where Find locations opens from, and the way to what would be sent. */
export const LAUNCH_PATHS = [
  {
    place: "the actions menu",
    openWindow: async (): Promise<void> => {
      fireEvent.click(
        screen.getByRole("button", { name: "More dataset actions" }),
      );
      fireEvent.click(
        await screen.findByRole("menuitem", {
          name: /^Find locations from addresses/,
        }),
      );
    },
    goToCheckPage: _goFromSetupToCheckPage,
  },
  {
    place: "Change settings in the section",
    openWindow: async (): Promise<void> => {
      fireEvent.click(screen.getByRole("button", { name: "Change settings" }));
    },
    goToCheckPage: _goFromSetupToCheckPage,
  },
  {
    place: "the new addresses in the section",
    openWindow: async (): Promise<void> => {
      fireEvent.click(
        screen.getByRole("button", { name: "Find 37 new locations" }),
      );
    },
    goToCheckPage: _waitForCheckPage,
  },
];

/** Opens a window whose listener is told only the run's ID. */
export async function openIdOnlyWindow(): Promise<void> {
  fireEvent.click(
    screen.getByRole("button", { name: "Open for an ID-only listener" }),
  );
  await _waitForCheckPage();
}

async function _refuseNextRead(status: 401 | 403): Promise<void> {
  const refusedRead = LocationReadScope.runRefusableRead({
    datasetIds: [TEST_DATASET_ID],
    read: async () => {
      throw Object.assign(new Error("Made-up refusal"), { status });
    },
  });
  await expect(refusedRead).rejects.toThrow("Made-up refusal");
}

/** Loses the connection and gets it back, as the same person. */
export async function reconnect(): Promise<void> {
  JobSession.suspend(getJobTicket());
  await JobSession.recheck();
}

/**
 * What ends an open window's session for a person who is then back. The first
 * three leave the session for background jobs as it was.
 */
export const SESSION_ENDINGS = [
  {
    ending: "the same person signed in again",
    endSession: async () => {
      LocationReadScope.onAuthChange("SIGNED_IN", TEST_USER_ID as User.Id);
    },
  },
  {
    ending: "the server answered 401 once",
    endSession: () => {
      return _refuseNextRead(401);
    },
  },
  {
    ending: "the dataset was refused and then shared again",
    endSession: () => {
      return _refuseNextRead(403);
    },
  },
  {
    ending: "the same person signed out and back in",
    endSession: async () => {
      LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
      JobSession.observe("SIGNED_OUT", undefined);
      LocationReadScope.onAuthChange("SIGNED_IN", TEST_USER_ID as User.Id);
      await _signInForTestRuns();
    },
  },
  {
    ending: "the connection was lost and came back",
    endSession: reconnect,
  },
] as const;

/** Ends the open window's session and waits until it says so. */
export async function endWindowSession(
  endSession: () => Promise<void>,
): Promise<void> {
  await act(endSession);
  await screen.findByRole("heading", { name: "Find locations stopped" });
}

/** Begins a new session in the window that stopped. */
export function startOver(): void {
  fireEvent.click(screen.getByRole("button", { name: "Start over" }));
}

/** Presses twice, at once, the button that sends the addresses agreed to. */
export function doublePressFindLocations(): void {
  const button = screen.getByRole("button", { name: "Find locations" });
  act(() => {
    button.click();
    button.click();
  });
}

/** Waits until the window closed by itself. */
export async function waitUntilWindowClosed(): Promise<void> {
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
}

/** The run that the page of the test dataset follows now, or "" for none. */
export function getFollowedTestJobId(): string | null {
  return screen.getByLabelText("Followed run").textContent;
}

/** Starts the server answers at once: the first run, then the second. */
export function acceptStarts(): Mock<FindLocationsServices["startRun"]> {
  return vi
    .fn<FindLocationsServices["startRun"]>()
    .mockResolvedValueOnce(serverRuns.firstId)
    .mockResolvedValue(serverRuns.secondId);
}

/** A first start that stays unanswered until `accept`. */
export function holdFirstStart(): {
  startRun: Mock<FindLocationsServices["startRun"]>;
  accept: () => Promise<void>;
} {
  const start = Promise.withResolvers<BackgroundJob.Id>();
  return {
    startRun: vi
      .fn<FindLocationsServices["startRun"]>()
      .mockReturnValueOnce(start.promise)
      .mockResolvedValue(serverRuns.secondId),
    accept: () => {
      return act(async () => {
        start.resolve(serverRuns.firstId);
        await start.promise;
      });
    },
  };
}

/** How often each read of the services was called. */
export function countReads(services: FindLocationsServices): number[] {
  const { collectAddressChains, getDatasetColumns } = services;
  return [collectAddressChains, getDatasetColumns].map((read) => {
    return vi.mocked(read).mock.calls.length;
  });
}

/** How often each call that sends or saves something was made. */
export function countSends(services: FindLocationsServices): number[] {
  const { recordConsent, saveSettings, searchAddress, startRun } = services;
  return [recordConsent, saveSettings, searchAddress, startRun].map((send) => {
    return vi.mocked<(...args: never[]) => unknown>(send).mock.calls.length;
  });
}
