// @vitest-environment happy-dom
/** Whose runs the page of a dataset agrees to follow. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  JOB_1_ID,
  JOB_2_ID,
  resetAllJobTestSingletons,
} from "@/hooks/jobs/useBackgroundJob/__tests__/useBackgroundJob.fixtures";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import { act, cleanup, renderHook } from "@/test-utils";
import {
  getJobTicket,
  LOCATED_ID,
  OTHER_ID,
  OTHER_WORKSPACE_ID,
  OWNER_ID,
  signIn,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import { StartedLocationsRunStore } from "@/views/DataManagerApp/FindLocationsModal/StartedLocationsRunStore/StartedLocationsRunStore";
import { useStartedLocationsRun } from "@/views/DataManagerApp/FindLocationsModal/StartedLocationsRunStore/useStartedLocationsRun";
import type { LocationsRunOwner } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "44444444-4444-4444-8444-444444444444" };
    },
  };
});

/** The session and access a window that opens now would hold. */
function _getLiveOwner(): LocationsRunOwner {
  const target = { workspaceId: WORKSPACE_ID, datasetId: LOCATED_ID };
  const accessToken = LocationReadScopeGuard.getToken(target);
  if (accessToken === undefined) {
    throw new Error("Expected a signed-in person");
  }
  return { ...target, ticket: getJobTicket(), accessToken };
}

function _renderStartedRun(datasetId = LOCATED_ID) {
  return renderHook(() => {
    return useStartedLocationsRun(datasetId);
  }).result;
}

function _signInAgain(): Promise<void> {
  return act(async () => {
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    JobSession.observe("SIGNED_OUT", undefined);
    await signIn(OWNER_ID);
  });
}

beforeEach(async () => {
  await signIn(OWNER_ID);
});

afterEach(() => {
  cleanup();
  StartedLocationsRunStore.resetForTests();
  resetAllJobTestSingletons();
  LocationReadScope.resetForTest();
});

describe("a run reported with the session it was agreed to in", () => {
  it("is followed by a page whose window was opened in an earlier session", async () => {
    const page = _renderStartedRun();
    const reportFromFirstOpening = page.current.onRunStarted;
    await _signInAgain();
    const owner = _getLiveOwner();

    act(() => {
      reportFromFirstOpening(JOB_1_ID, owner);
    });

    expect(page.current.jobId).toBe(JOB_1_ID);
  });

  it.each([
    {
      field: "workspace",
      change: () => {
        return { workspaceId: OTHER_WORKSPACE_ID };
      },
    },
    {
      field: "dataset",
      change: () => {
        return { datasetId: OTHER_ID };
      },
    },
    {
      field: "access",
      change: () => {
        return { accessToken: "an earlier access" };
      },
    },
    {
      field: "sign-in",
      change: () => {
        const { revision, scope } = getJobTicket();
        const generation = scope.generation - 1;
        return { ticket: { scope: { ...scope, generation }, revision } };
      },
    },
    {
      field: "connection",
      change: () => {
        const { revision, scope } = getJobTicket();
        return { ticket: { scope, revision: revision - 1 } };
      },
    },
  ])(
    "is followed nowhere for another $field, though this page follows runs",
    ({ change }) => {
      const page = _renderStartedRun();
      const otherPage = _renderStartedRun(OTHER_ID);
      const otherOwner = { ..._getLiveOwner(), ...change() };
      act(() => {
        page.current.onRunStarted(JOB_2_ID);
      });
      expect(page.current.jobId).toBe(JOB_2_ID);

      act(() => {
        page.current.onRunStarted(JOB_1_ID, otherOwner);
      });

      expect(page.current.jobId).toBe(JOB_2_ID);
      expect(otherPage.current.jobId).toBeUndefined();
    },
  );

  it.each([
    { ending: "the same person signed out and back in", end: _signInAgain },
    {
      ending: "the dataset was refused and then shared again",
      end: async () => {
        act(() => {
          LocationReadScope.revoke(LOCATED_ID);
        });
      },
    },
    {
      ending: "the connection was lost",
      end: async () => {
        act(() => {
          JobSession.suspend(getJobTicket());
        });
      },
    },
    {
      ending: "the connection was lost and came back",
      end: async () => {
        await act(async () => {
          JobSession.suspend(getJobTicket());
          await JobSession.recheck();
        });
      },
    },
  ])(
    "is not followed once $ending, though this page follows runs",
    async ({ end }) => {
      const page = _renderStartedRun();
      const retiredOwner = _getLiveOwner();
      await end();
      act(() => {
        page.current.onRunStarted(JOB_2_ID);
      });
      expect(page.current.jobId).toBe(JOB_2_ID);

      act(() => {
        page.current.onRunStarted(JOB_1_ID, retiredOwner);
      });

      expect(page.current.jobId).toBe(JOB_2_ID);
    },
  );
});

describe("a run reported without a session", () => {
  it("is followed in the session of the render it was reported to", () => {
    const page = _renderStartedRun();

    act(() => {
      page.current.onRunStarted(JOB_1_ID);
    });

    expect(page.current.jobId).toBe(JOB_1_ID);
  });

  it("is not followed once that session ended", async () => {
    const page = _renderStartedRun();
    const reportFromFirstOpening = page.current.onRunStarted;
    await _signInAgain();

    act(() => {
      reportFromFirstOpening(JOB_1_ID);
    });

    expect(page.current.jobId).toBeUndefined();
  });
});
