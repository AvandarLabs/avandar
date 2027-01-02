/** What a dataset page does for the runs started from it, until they show. */
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  advanceTimers,
  JOB_1_ID,
  JOB_2_ID,
  makeDeferred,
  makeJobRow,
  settleDeferred,
} from "@/hooks/jobs/useBackgroundJob/__tests__/useBackgroundJob.fixtures";
import { useBackgroundJob } from "@/hooks/jobs/useBackgroundJob/useBackgroundJob";
import { fireEvent, render, screen } from "@/test-utils";
import {
  FINISHED_ROW,
  getFollowedJobId,
  openDatasetPage,
  openWindowFromSection,
  reportStartedRun,
  RUNNING_ROW,
  runTest,
  setUpRunTest,
  showFoundLocations,
  signInToPage,
  tearDownRunTest,
} from "@/views/DataManagerApp/DatasetMetaView/__tests__/locationsRunRefresh.fixtures";
import {
  allowDatasetRead,
  LOCATED_ID,
  makeReadTicket,
  OTHER_ID,
  OTHER_WORKSPACE_ID,
  OWNER_ID,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import type { User } from "$/models/User/User";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";

const OTHER_USER_ID = "66666666-6666-4666-8666-666666666666" as User.Id;

/** What follows every running job outside the dataset page. */
function Shell(): null {
  useBackgroundJob(JOB_1_ID);
  return null;
}

beforeEach(setUpRunTest);

afterEach(tearDownRunTest);

describe("a run started from the dataset page", () => {
  it("shows the new locations once the run ends", async () => {
    allowDatasetRead();
    await signInToPage(OWNER_ID);
    const { observer } = showFoundLocations();
    openDatasetPage();
    fireEvent.click(screen.getByRole("button", { name: "Start a run" }));
    await advanceTimers(2_000);
    expect(observer.getCurrentResult().data).toBe("read 1");

    runTest.jobRow = FINISHED_ROW;
    await advanceTimers(5_000);

    expect(observer.getCurrentResult().data).toBe("read 2");
  });

  it("shows the new locations when the person returns after a failed refresh", async () => {
    const authorize = allowDatasetRead();
    await signInToPage(OWNER_ID);
    const { observer } = showFoundLocations();
    const leavePage = openDatasetPage();
    fireEvent.click(screen.getByRole("button", { name: "Start a run" }));
    await advanceTimers(2_000);
    authorize.mockRejectedValue(new Error("Made-up outage"));
    runTest.jobRow = FINISHED_ROW;
    await advanceTimers(5_000);
    expect(observer.getCurrentResult().data).toBe("read 1");
    leavePage();
    authorize.mockRestore();
    allowDatasetRead();

    openDatasetPage();
    await advanceTimers(5_000);

    expect(observer.getCurrentResult().data).toBe("read 2");
  });

  it("stops following the run once its locations show", async () => {
    const authorize = allowDatasetRead();
    await signInToPage(OWNER_ID);
    const leavePage = openDatasetPage();
    fireEvent.click(screen.getByRole("button", { name: "Start a run" }));
    expect(getFollowedJobId()).toBe(JOB_1_ID);
    runTest.jobRow = FINISHED_ROW;
    await advanceTimers(5_000);
    expect(getFollowedJobId()).toBeUndefined();
    leavePage();
    authorize.mockClear();

    openDatasetPage();
    await advanceTimers(5_000);

    expect(authorize).not.toHaveBeenCalled();
  });

  it("is not followed for the next person who signs in", async () => {
    const authorize = allowDatasetRead();
    await signInToPage(OWNER_ID);
    const leavePage = openDatasetPage();
    fireEvent.click(screen.getByRole("button", { name: "Start a run" }));
    await advanceTimers(2_000);
    leavePage();
    await signInToPage(OTHER_USER_ID);
    authorize.mockClear();
    runTest.jobRow = FINISHED_ROW;

    openDatasetPage();
    await advanceTimers(5_000);

    expect(authorize).not.toHaveBeenCalled();
  });
});

describe("a run started from the Locations section", () => {
  it.each(["succeeded", "failed", "cancelled"] as const)(
    "shows what a run that %s found, once, after the person left and returned",
    async (status) => {
      const authorize = allowDatasetRead();
      await signInToPage(OWNER_ID);
      const { observer, queryFn } = showFoundLocations();
      render(
        <QueryClientProvider client={runTest.queryClient}>
          <Shell />
        </QueryClientProvider>,
      );
      const leavePage = openDatasetPage();
      await openWindowFromSection();
      reportStartedRun();
      await advanceTimers(2_000);
      leavePage();
      openDatasetPage();
      await advanceTimers(2_000);
      expect(observer.getCurrentResult().data).toBe("read 1");

      runTest.jobRow = { ...FINISHED_ROW, status };
      await advanceTimers(60_000);

      expect(observer.getCurrentResult().data).toBe("read 2");
      expect(queryFn).toHaveBeenCalledTimes(2);
      // The shell and the page each check access, and share one refresh.
      authorize.mockClear();
      await advanceTimers(60_000);
      expect(authorize).not.toHaveBeenCalled();
    },
  );

  it("shows the new locations when the person returns after a failed refresh", async () => {
    const authorize = allowDatasetRead();
    await signInToPage(OWNER_ID);
    const { observer } = showFoundLocations();
    const leavePage = openDatasetPage();
    await openWindowFromSection();
    reportStartedRun();
    authorize.mockRejectedValue(new Error("Made-up outage"));
    runTest.jobRow = FINISHED_ROW;
    await advanceTimers(5_000);
    expect(observer.getCurrentResult().data).toBe("read 1");
    leavePage();
    authorize.mockRestore();
    allowDatasetRead();

    openDatasetPage();
    await advanceTimers(5_000);

    expect(observer.getCurrentResult().data).toBe("read 2");
  });

  it("goes on following a newer run when an older one's refresh ends late", async () => {
    const authorize = allowDatasetRead();
    await signInToPage(OWNER_ID);
    const { observer } = showFoundLocations();
    openDatasetPage();
    await openWindowFromSection();
    reportStartedRun();
    const access = makeDeferred<LocationReadScopeTicket>();
    authorize.mockReturnValueOnce(access.promise);
    runTest.jobRow = FINISHED_ROW;
    await advanceTimers(5_000);
    runTest.otherJobRow = { ...RUNNING_ROW, id: JOB_2_ID };
    reportStartedRun(JOB_2_ID);
    await settleDeferred(access, makeReadTicket());
    await advanceTimers(2_000);
    expect(observer.getCurrentResult().data).toBe("read 2");

    runTest.otherJobRow = { ...FINISHED_ROW, id: JOB_2_ID };
    await advanceTimers(5_000);

    expect(observer.getCurrentResult().data).toBe("read 3");
  });

  it.each([
    {
      what: "a run of another kind",
      row: makeJobRow({ ...FINISHED_ROW, job_type: "other" as never }),
    },
    {
      what: "a run for a dataset this person cannot read",
      row: makeJobRow({ ...FINISHED_ROW, dataset_id: OTHER_ID }),
    },
    {
      what: "a run in a workspace this person cannot read",
      row: makeJobRow({ ...FINISHED_ROW, workspace_id: OTHER_WORKSPACE_ID }),
    },
    { what: "no run", row: undefined },
  ])(
    "reads no locations and goes on following when the server finds $what",
    async ({ row }) => {
      allowDatasetRead().mockImplementation(
        async ({ datasetId, workspaceId }) => {
          if (datasetId !== LOCATED_ID || workspaceId !== WORKSPACE_ID) {
            throw new Error("Made-up refusal");
          }
          return makeReadTicket();
        },
      );
      await signInToPage(OWNER_ID);
      const { queryFn } = showFoundLocations();
      openDatasetPage();
      await openWindowFromSection();
      runTest.otherJobRow =
        row === undefined ? undefined : { ...row, id: JOB_2_ID };
      reportStartedRun(JOB_2_ID);

      await advanceTimers(10_000);

      expect(queryFn).toHaveBeenCalledTimes(1);
      expect(getFollowedJobId()).toBe(JOB_2_ID);
    },
  );

  it("shows nothing new to someone who follows a run but lost the dataset", async () => {
    const authorize = allowDatasetRead();
    await signInToPage(OWNER_ID);
    const { observer } = showFoundLocations();
    openDatasetPage();
    await openWindowFromSection();
    reportStartedRun();
    await advanceTimers(2_000);
    authorize.mockRejectedValue(new Error("Made-up refusal"));

    runTest.jobRow = FINISHED_ROW;
    await advanceTimers(5_000);

    expect(observer.getCurrentResult().data).toBe("read 1");
  });
});
