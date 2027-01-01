// @vitest-environment happy-dom
/**
 * Verifies which local datasets survive a page reload, with the real cache
 * provider, dataset client and browser database. Only the network, the session
 * and the route's user and workspace are replaced.
 */
import { sleep } from "@avandar/utils";
import "fake-indexeddb/auto";
import { modals } from "@mantine/modals";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { clear, get } from "idb-keyval";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { SignedInPerson } from "@/clients/localRecords/SignedInPerson";
import { useSyncLocalDatasets } from "@/components/layouts/RootLayout/useRootWorkspaceChecks/useSyncLocalDatasets/useSyncLocalDatasets";
import { AvandarQueryClientProvider } from "@/components/providers/AvandarQueryClientProvider/AvandarQueryClientProvider";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { Logger } from "@/utils/Logger";
import type { User } from "$/models/User/User";

const USER_ID = "44444444-4444-4444-8444-444444444444" as User.Id;
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222";
const OLD_ID = "11111111-1111-4111-8111-111111111111";
const JUST_SAVED_ID = "11111111-1111-4111-8111-111111111112";
const DELETED_ID = "11111111-1111-4111-8111-111111111113";
const PERSISTED_CACHE_KEY = "avandar-react-query-cache";

const { getCurrentSessionMock, waitForPlatformMock } = vi.hoisted(() => {
  return { getCurrentSessionMock: vi.fn(), waitForPlatformMock: vi.fn() };
});

vi.mock("$/platform/waitForPlatform/waitForPlatform", () => {
  return { waitForPlatform: waitForPlatformMock };
});

vi.mock("@/clients/AuthClient/AuthClient", () => {
  return { AuthClient: { getCurrentSession: getCurrentSessionMock } };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  const user = { id: "44444444-4444-4444-8444-444444444444" };
  return {
    useCurrentUser: () => {
      return user;
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  const workspace = { id: "22222222-2222-4222-8222-222222222222" };
  return {
    useCurrentWorkspace: () => {
      return workspace;
    },
  };
});

function _createServerRow(id: string): object {
  return {
    id,
    name: id,
    description: null,
    source_type: "csv_file",
    is_restricted: false,
    owner_id: USER_ID,
    owner_profile_id: "55555555-5555-4555-8555-555555555555",
    workspace_id: WORKSPACE_ID,
    date_of_last_sync: null,
    created_at: "2026-07-27T12:00:00.000+00:00",
    updated_at: "2026-07-27T12:00:00.000+00:00",
  };
}

/** The last answer to each address, as the service worker keeps them. */
const serviceWorkerCache = new Map<string, readonly string[]>();

/**
 * Makes the server list these datasets. Without a list the server is out of
 * reach, and the service worker repeats its last answer to the same address.
 */
function _setServerDatasets(datasetIds: readonly string[] | undefined): void {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.includes("/rest/v1/datasets?")) {
      return new Response("{}", { status: 500 });
    }
    const answer = datasetIds ?? serviceWorkerCache.get(url);
    if (!answer) {
      // The Supabase client repeats a request that got no response at all.
      // That would let one test's page still be busy in the next test.
      return new Response("{}", { status: 500 });
    }
    serviceWorkerCache.set(url, answer);
    return Response.json(answer.map(_createServerRow));
  });
}

async function _saveLocalDatasets(
  datasetIds: readonly string[],
): Promise<void> {
  await AvaDexie.DB.table("LocalDataset").bulkPut(
    datasetIds.map((datasetId) => {
      return {
        datasetId,
        workspaceId: WORKSPACE_ID,
        userId: USER_ID,
        parseStatus: "ready",
      };
    }),
  );
}

async function _getLocalDatasetIds(): Promise<unknown[]> {
  return AvaDexie.DB.table("LocalDataset").toCollection().primaryKeys();
}

function Checks(): null {
  useSyncLocalDatasets();
  return null;
}

function _openPage(): void {
  render(
    <AvandarQueryClientProvider userId={USER_ID}>
      <Checks />
    </AvandarQueryClientProvider>,
  );
}

/** Waits until the page has looked for missing data, and then a bit longer. */
async function _waitForChecks(): Promise<void> {
  await waitFor(() => {
    const answers = AvaQueryClient.getQueriesData({
      queryKey: ["missing-datasets"],
    });
    expect(answers).toContainEqual([expect.anything(), []]);
  });
  await act(async () => {
    await sleep(200);
  });
}

/**
 * Opens the page while the server lists only the old dataset, waits until
 * that list is on disk, and closes the page. Then a dataset is saved here,
 * and the row of one that was deleted elsewhere is still here.
 */
async function _leavePageWithOutdatedList(): Promise<void> {
  _setServerDatasets([OLD_ID]);
  await _saveLocalDatasets([OLD_ID]);
  _openPage();
  await waitFor(
    async () => {
      expect(await get(PERSISTED_CACHE_KEY)).toContain(OLD_ID);
    },
    { timeout: 5_000 },
  );
  cleanup();
  AvaQueryClient.clear();
  await _saveLocalDatasets([JUST_SAVED_ID, DELETED_ID]);
}

describe("local datasets after a reload", () => {
  beforeEach(async () => {
    vi.spyOn(modals, "open").mockReturnValue("modal");
    waitForPlatformMock.mockResolvedValue("web");
    getCurrentSessionMock.mockResolvedValue({ user: { id: USER_ID } });
    SignedInPerson.setId(USER_ID);
    await _leavePageWithOutdatedList();
  });

  afterEach(async () => {
    cleanup();
    AvaQueryClient.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    serviceWorkerCache.clear();
    await clear();
    await AvaDexie.DB.table("LocalDataset").clear();
  });

  it("deletes only what the server no longer lists, although the restored list is older", async () => {
    _setServerDatasets([OLD_ID, JUST_SAVED_ID]);

    _openPage();

    await waitFor(async () => {
      expect(await _getLocalDatasetIds()).not.toContain(DELETED_ID);
    });
    expect(await _getLocalDatasetIds()).toEqual([OLD_ID, JUST_SAVED_ID]);
  });

  it("logs a cleanup that failed, without naming a dataset or its owner", async () => {
    const logError = vi.spyOn(Logger, "error").mockImplementation(() => {});
    vi.spyOn(LocalDatasetClient, "bulkDelete").mockRejectedValue(
      new TypeError(`Could not delete ${DELETED_ID} of ${USER_ID}`),
    );
    _setServerDatasets([OLD_ID, JUST_SAVED_ID]);

    _openPage();

    await waitFor(() => {
      expect(logError).toHaveBeenCalledWith(
        "Removing local datasets that the server no longer lists failed",
        { reason: "TypeError" },
      );
    });
    expect(JSON.stringify(logError.mock.calls)).not.toMatch(
      new RegExp([DELETED_ID, USER_ID, WORKSPACE_ID].join("|")),
    );
  });

  it.each([
    {
      condition: "while offline",
      arrange: () => {
        _setServerDatasets([]);
        vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
      },
    },
    {
      condition: "when only the service worker still answers",
      arrange: () => {
        _setServerDatasets(undefined);
      },
    },
    {
      condition: "when the session ended, so that the server lists nothing",
      arrange: () => {
        _setServerDatasets([]);
        getCurrentSessionMock.mockResolvedValue(undefined);
      },
    },
    {
      condition: "in the desktop app, whose own list can be behind the server",
      arrange: () => {
        waitForPlatformMock.mockResolvedValue("desktop");
        vi.spyOn(DatasetClient, "getAll").mockResolvedValue([]);
      },
    },
  ])("deletes nothing $condition", async ({ arrange }) => {
    arrange();

    _openPage();
    await _waitForChecks();

    expect(await _getLocalDatasetIds()).toEqual([
      OLD_ID,
      JUST_SAVED_ID,
      DELETED_ID,
    ]);
  });
});
