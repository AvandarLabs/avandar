/** Which runs a dataset page follows after its window started over. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  advanceTimers,
  resetAllJobTestSingletons,
} from "@/hooks/jobs/useBackgroundJob/__tests__/useBackgroundJob.fixtures";
import { act, cleanup, screen } from "@/test-utils";
import {
  advanceToNextRead,
  discoverInShell,
  doublePressFindLocations,
  endWindowSession,
  getFollowedTestJobId,
  LAUNCH_PATHS,
  openIdOnlyWindow,
  openTestPage,
  reconnect,
  resetServerRuns,
  serverRuns,
  SESSION_ENDINGS,
  signInToTestPage,
  startOver,
  waitUntilWindowClosed,
} from "@/views/DataManagerApp/DatasetMetaView/__tests__/locationsRunStartOver.fixtures";
import {
  createServicesWithSavedSettings,
  goToStartPage,
  resetTestWindow,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.window.fixtures";
import { StartedLocationsRunStore } from "@/views/DataManagerApp/FindLocationsModal/StartedLocationsRunStore/StartedLocationsRunStore";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { createFindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/createFindLocationsServices";
import type { FindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { Mock } from "vitest";

const { createServices, renderNothing } = vi.hoisted(() => {
  return {
    createServices: vi.fn<typeof createFindLocationsServices>(),
    renderNothing: () => {
      return null;
    },
  };
});

vi.mock(
  "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/createFindLocationsServices",
  () => {
    return { createFindLocationsServices: createServices };
  },
);

vi.mock(
  "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMap/PreviewMap",
  () => {
    return { PreviewMap: renderNothing };
  },
);

vi.mock("@/hooks/workspaces/useCurrentWorkspace", async () => {
  const { useTestWorkspace } =
    await import("@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.workspace.fixtures");
  return { useCurrentWorkspace: useTestWorkspace };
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

vi.mock("@/hooks/datasets/useCanEditDataset/useCanEditDataset", () => {
  return {
    useCanEditDataset: () => {
      return { canEdit: true, isLoading: false };
    },
  };
});

vi.mock("@/hooks/datasets/useLinkedDatasets/useLinkedDatasets", () => {
  return {
    useLinkedDatasets: () => {
      return { linkedDatasets: [], isLoading: false };
    },
  };
});

vi.mock("@tanstack/react-router", async (importActual) => {
  return {
    ...(await importActual<object>()),
    useNavigate: () => {
      return vi.fn();
    },
  };
});

vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/ShareDatasetMenuItem",
  () => {
    return { ShareDatasetMenuItem: renderNothing };
  },
);

vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DictionaryMenuItems",
  () => {
    return { DictionaryMenuItems: renderNothing };
  },
);

vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetRefreshMenuItem",
  () => {
    return { DatasetRefreshMenuItem: renderNothing };
  },
);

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

/**
 * Gives each window session services of its own that share `startRun` and the
 * records of every call.
 */
function _provideServices(
  startRun: FindLocationsServices["startRun"],
): FindLocationsServices {
  const services = createServicesWithSavedSettings({ startRun });
  createServices.mockImplementation(() => {
    return { ...services };
  });
  return services;
}

/**
 * Starts the server answers at once, with the first run and then the second.
 */
function _acceptStarts(): Mock<FindLocationsServices["startRun"]> {
  return vi
    .fn<FindLocationsServices["startRun"]>()
    .mockResolvedValueOnce(serverRuns.firstId)
    .mockResolvedValue(serverRuns.secondId);
}

/** A first start that stays unanswered until `accept`. */
function _holdFirstStart(): {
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

function _countReads(services: FindLocationsServices): number[] {
  const { collectAddressChains, getDatasetColumns } = services;
  return [collectAddressChains, getDatasetColumns].map((read) => {
    return vi.mocked(read).mock.calls.length;
  });
}

function _countSends(services: FindLocationsServices): number[] {
  const { recordConsent, saveSettings, searchAddress, startRun } = services;
  return [recordConsent, saveSettings, searchAddress, startRun].map((send) => {
    return vi.mocked<(...args: never[]) => unknown>(send).mock.calls.length;
  });
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  createServices.mockReset();
  resetServerRuns();
});

afterEach(() => {
  cleanup();
  StartedLocationsRunStore.resetForTests();
  resetAllJobTestSingletons();
  resetTestWindow();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe.each(LAUNCH_PATHS)(
  "a window opened from $place",
  ({ goToCheckPage, openWindow }) => {
    it.each(SESSION_ENDINGS)(
      "requires fresh agreement after Start over when $ending",
      async ({ endSession }) => {
        await signInToTestPage();
        openTestPage();
        const services = _provideServices(_acceptStarts());
        await openWindow();
        await goToCheckPage();
        await goToStartPage();
        const readsBefore = _countReads(services);
        const sendsBefore = _countSends(services);
        await endWindowSession(endSession);

        startOver();
        await goToCheckPage();

        expect(
          await screen.findByRole("button", { name: "Agree and preview" }),
        ).toBeEnabled();
        _countReads(services).forEach((readCount, index) => {
          expect(readCount).toBeGreaterThan(readsBefore[index] ?? 0);
        });
        expect(_countSends(services)).toEqual(sendsBefore);
        expect(getFollowedTestJobId()).toBe("");
      },
    );

    it.each(SESSION_ENDINGS)(
      "follows the new run after Start over when $ending",
      async ({ endSession }) => {
        await signInToTestPage();
        const { queryFn } = openTestPage();
        const services = _provideServices(_acceptStarts());
        const { firstId, reads } = serverRuns;
        await openWindow();
        await goToCheckPage();
        await goToStartPage();
        await endWindowSession(endSession);
        startOver();
        await goToCheckPage();
        await goToStartPage();
        queryFn.mockClear();

        doublePressFindLocations();
        await waitUntilWindowClosed();

        expect(getFollowedTestJobId()).toBe(firstId);
        expect(services.startRun).toHaveBeenCalledTimes(1);
        expect(services.recordConsent).toHaveBeenCalledTimes(1);

        // The shell joins the page's reads of the run: one every two seconds.
        discoverInShell(firstId);
        await advanceToNextRead();
        await advanceTimers(4_100);
        expect(reads).toEqual([firstId, firstId]);
        expect(queryFn).not.toHaveBeenCalled();

        serverRuns.status = "succeeded";
        await advanceToNextRead();
        await advanceTimers(10_000);

        expect(getFollowedTestJobId()).toBe("");
        expect(queryFn).toHaveBeenCalledTimes(1);
        expect(reads).toEqual([]);
        expect(services.startRun).toHaveBeenCalledTimes(1);
      },
    );

    it.each(SESSION_ENDINGS)(
      "ignores a late result from the prior opening when $ending",
      async ({ endSession }) => {
        await signInToTestPage();
        const { queryFn } = openTestPage();
        const { accept, startRun } = _holdFirstStart();
        const services = _provideServices(startRun);
        await openWindow();
        await goToCheckPage();
        await goToStartPage();
        doublePressFindLocations();
        await endWindowSession(endSession);
        startOver();
        await goToCheckPage();
        queryFn.mockClear();
        serverRuns.status = "succeeded";

        await accept();
        await advanceTimers(5_000);

        expect(getFollowedTestJobId()).toBe("");
        expect(
          screen.getByRole("heading", { name: "Check what will be sent" }),
        ).toBeInTheDocument();
        expect(startRun).toHaveBeenCalledTimes(1);
        expect(services.recordConsent).toHaveBeenCalledTimes(1);
        expect(serverRuns.reads).toEqual([]);
        expect(queryFn).not.toHaveBeenCalled();
      },
    );

    it("keeps following the new run when the prior opening's result comes after it", async () => {
      await signInToTestPage();
      const { queryFn } = openTestPage();
      const { accept, startRun } = _holdFirstStart();
      _provideServices(startRun);
      const { secondId } = serverRuns;
      await openWindow();
      await goToCheckPage();
      await goToStartPage();
      doublePressFindLocations();
      await endWindowSession(SESSION_ENDINGS[0].endSession);
      startOver();
      await goToCheckPage();
      await goToStartPage();
      queryFn.mockClear();
      doublePressFindLocations();
      await waitUntilWindowClosed();
      expect(getFollowedTestJobId()).toBe(secondId);

      await accept();
      expect(getFollowedTestJobId()).toBe(secondId);
      serverRuns.status = "succeeded";
      await advanceTimers(5_000);

      expect(getFollowedTestJobId()).toBe("");
      expect(queryFn).toHaveBeenCalledTimes(1);
      expect(new Set(serverRuns.reads)).toEqual(new Set([secondId]));
      expect(startRun).toHaveBeenCalledTimes(2);
    });
  },
);

describe("a window whose listener takes only the run's ID", () => {
  it("has its run followed", async () => {
    await signInToTestPage();
    openTestPage();
    _provideServices(_acceptStarts());
    await openIdOnlyWindow();
    await goToStartPage();

    doublePressFindLocations();
    await waitUntilWindowClosed();

    expect(getFollowedTestJobId()).toBe(serverRuns.firstId);
  });

  it("has its run followed when the connection came back before it was accepted", async () => {
    await signInToTestPage();
    openTestPage();
    const { accept, startRun } = _holdFirstStart();
    _provideServices(startRun);
    await openIdOnlyWindow();
    await goToStartPage();
    doublePressFindLocations();
    await endWindowSession(reconnect);

    await accept();

    expect(getFollowedTestJobId()).toBe(serverRuns.firstId);
  });
});

describe("the offer to find the new addresses during a followed run", () => {
  it.each(["succeeded", "failed", "cancelled"] as const)(
    "is withheld until the run ends as %s",
    async (ending) => {
      await signInToTestPage();
      openTestPage();
      _provideServices(_acceptStarts());
      const queryOffer = () => {
        return screen.queryByRole("button", { name: "Find 37 new locations" });
      };
      const path = LAUNCH_PATHS[2]!;
      await path.openWindow();
      await path.goToCheckPage();
      await goToStartPage();
      doublePressFindLocations();
      await waitUntilWindowClosed();
      discoverInShell(serverRuns.firstId);
      await advanceToNextRead();

      expect(getFollowedTestJobId()).toBe(serverRuns.firstId);
      expect(queryOffer()).toBeNull();

      serverRuns.status = ending;
      await advanceToNextRead();
      await advanceTimers(1_000);

      expect(getFollowedTestJobId()).toBe("");
      expect(queryOffer()).not.toBeNull();
    },
  );
});
