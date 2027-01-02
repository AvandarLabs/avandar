/** Which session's runs a dataset page follows. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { advanceTimers } from "@/hooks/jobs/useBackgroundJob/__tests__/useBackgroundJob.fixtures";
import { act, fireEvent, screen } from "@/test-utils";
import {
  FINISHED_ROW,
  openDatasetPage,
  openWindowFromSection,
  reportStartedRun,
  runTest,
  setUpRunTest,
  showFoundLocations,
  signInToPage,
  tearDownRunTest,
} from "@/views/DataManagerApp/DatasetMetaView/__tests__/locationsRunRefresh.fixtures";
import {
  allowDatasetRead,
  getJobTicket,
  LOCATED_ID,
  OWNER_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";

beforeEach(setUpRunTest);

afterEach(tearDownRunTest);

describe.each([
  {
    place: "the actions menu",
    openWindowHere: async () => {
      fireEvent.click(screen.getByRole("button", { name: "Open the window" }));
    },
  },
  { place: "the Locations section", openWindowHere: openWindowFromSection },
])("a run started from $place in an earlier session", ({ openWindowHere }) => {
  it.each([
    {
      change: "the same person signed in again",
      endSession: () => {
        return signInToPage(OWNER_ID);
      },
    },
    {
      change: "the same person signed out and back in",
      endSession: async () => {
        act(() => {
          LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
          JobSession.observe("SIGNED_OUT", undefined);
        });
        await signInToPage(OWNER_ID);
      },
    },
    {
      change: "access to the dataset ended and came back",
      endSession: async () => {
        act(() => {
          LocationReadScope.revoke(LOCATED_ID);
        });
      },
    },
  ])(
    "is not followed when $change while the page was closed",
    async ({ endSession }) => {
      const authorize = allowDatasetRead();
      await signInToPage(OWNER_ID);
      const leavePage = openDatasetPage();
      await openWindowHere();
      reportStartedRun();
      await advanceTimers(2_000);
      leavePage();
      await endSession();
      authorize.mockClear();
      runTest.jobRow = FINISHED_ROW;

      openDatasetPage();
      await advanceTimers(5_000);

      expect(authorize).not.toHaveBeenCalled();
    },
  );

  it.each([
    {
      change: "the same person signed in again",
      endSession: () => {
        return signInToPage(OWNER_ID);
      },
    },
    {
      change: "access to the dataset ended and came back",
      endSession: async () => {
        act(() => {
          LocationReadScope.revoke(LOCATED_ID);
        });
      },
    },
  ])(
    "is not followed when $change before the run started",
    async ({ endSession }) => {
      const authorize = allowDatasetRead();
      await signInToPage(OWNER_ID);
      openDatasetPage();
      await openWindowHere();
      await endSession();
      authorize.mockClear();
      runTest.jobRow = FINISHED_ROW;

      reportStartedRun();
      await advanceTimers(5_000);

      expect(authorize).not.toHaveBeenCalled();
    },
  );

  it("is followed when the connection was lost and came back before it started", async () => {
    allowDatasetRead();
    await signInToPage(OWNER_ID);
    const { observer } = showFoundLocations();
    openDatasetPage();
    await openWindowHere();
    const ticket = getJobTicket();
    await act(async () => {
      JobSession.suspend(ticket);
      await JobSession.recheck();
    });
    expect(getJobTicket().revision).not.toBe(ticket.revision);
    runTest.jobRow = FINISHED_ROW;

    reportStartedRun();
    await advanceTimers(5_000);

    expect(observer.getCurrentResult().data).toBe("read 2");
  });
});
