/** What the window reads, saves and looks up. */
import { where } from "@avandar/utils";
import { QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GeocodeRequestError } from "$/ServerApiClient";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  makeCandidate,
  TEST_COLUMNS,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  allowDatasetRead,
  LOCATED_ID,
  LOCATED_KEYS,
  OWNER_ID,
  showQuery,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import {
  SEARCH,
  spyOnClients,
  CALLS,
  ENDINGS,
} from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/__tests__/createFindLocationsServices.clients.fixtures";
import {
  makeWindowSettings,
  openTestWindow,
  resetTestWindow,
  WINDOW_DRAFT,
} from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/__tests__/createFindLocationsServices.fixtures";
import type { TestWindow } from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/__tests__/createFindLocationsServices.fixtures";

vi.mock("$/db/supabase/AvaSupabase", () => {
  const fail = vi.fn(() => {
    throw new Error("Unexpected Supabase request");
  });
  return {
    AvaSupabase: {
      db: () => {
        return { from: fail, rpc: fail };
      },
    },
  };
});

// The session is frozen, and a spy needs an object it can change.
vi.mock(
  "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession")
      >();
    return {
      ...original,
      WorkspaceQuerySession: { ...original.WorkspaceQuerySession },
    };
  },
);

afterEach(() => {
  resetTestWindow();
});

describe("getDatasetColumns", () => {
  it("reads the dataset's columns from the server", async () => {
    const clients = spyOnClients();
    const { services } = await openTestWindow();

    expect(
      await services.getDatasetColumns({ datasetId: LOCATED_ID }),
    ).toStrictEqual(TEST_COLUMNS);
    expect(clients.columns).toHaveBeenCalledWith(
      where("dataset_id", "eq", LOCATED_ID),
    );
  });

  it("sends nothing for the dataset once the server refused its columns", async () => {
    const clients = spyOnClients();
    clients.columns.mockRejectedValue(
      Object.assign(new Error("Forbidden"), { status: 403 }),
    );
    const { services } = await openTestWindow();

    await expect(CALLS.columns(services)).rejects.toThrow(
      "access to the dataset ended",
    );
    await expect(CALLS.search(services)).rejects.toThrow();
    await expect(CALLS.save(services)).rejects.toThrow();

    expect(clients.search).not.toHaveBeenCalled();
    expect(clients.save).not.toHaveBeenCalled();
  });
});

describe("getSavedSettingsQuery", () => {
  it("returns the app's own query for the dataset, unchanged", async () => {
    const getQuery = vi.spyOn(CatalogReads, "getGeocodingBindingQuery");
    const { services } = await openTestWindow();

    const query = services.getSavedSettingsQuery(LOCATED_ID);

    expect(query).toBe(getQuery.mock.results.at(-1)?.value);
    expect(getQuery).toHaveBeenLastCalledWith(LOCATED_ID);
  });

  it("shows the new settings, never the old ones, once a save is refreshed", async () => {
    const clients = spyOnClients();
    const before = makeWindowSettings({ countryCode: "cl" });
    const after = makeWindowSettings({
      updatedAt: "2026-12-20T11:00:00.000001+00:00",
    });
    let stored = before;
    clients.save.mockImplementation(async () => {
      stored = after;
      return after;
    });
    const { queryClient, services } = await openTestWindow();
    allowDatasetRead();
    LocationReadScope.setDependenciesForTest({ queryClient });
    CatalogReads.setDependenciesForTest({
      queryClient,
      getDatasetById: async () => {
        return { id: LOCATED_ID, workspaceId: WORKSPACE_ID } as never;
      },
      getGeocodingBindingByDatasetId: async () => {
        return stored;
      },
      assertMembershipFn: async () => {
        return OWNER_ID;
      },
      assertRelationsFn: async () => {
        return [LOCATED_ID];
      },
    });
    const observer = new QueryObserver(
      queryClient,
      services.getSavedSettingsQuery(LOCATED_ID),
    );
    const hide = observer.subscribe(() => {});
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toEqual(before);
    });

    await services.saveSettings(WINDOW_DRAFT);
    await services.refreshLocatedDataset();

    expect(observer.getCurrentResult().data).toEqual(after);
    hide();
  });
});

describe("readSavedSettings", () => {
  it("asks the server on every call, also when an answer is cached", async () => {
    const clients = spyOnClients();
    const before = makeWindowSettings();
    const after = makeWindowSettings({ countryCode: "cl" });
    clients.settings.mockResolvedValueOnce(before).mockResolvedValueOnce(after);
    const { queryClient, services } = await openTestWindow();
    queryClient.setQueryData(LOCATED_KEYS.settings, before);

    expect(await services.readSavedSettings()).toEqual(before);
    expect(await services.readSavedSettings()).toEqual(after);

    expect(clients.settings).toHaveBeenCalledWith({ datasetId: LOCATED_ID });
  });

  it("returns undefined when nothing is saved", async () => {
    spyOnClients().settings.mockResolvedValue(undefined);
    const { services } = await openTestWindow();

    expect(await services.readSavedSettings()).toBeUndefined();
  });

  it("rejects when the server does not answer", async () => {
    spyOnClients().settings.mockRejectedValue(new TypeError("Failed to fetch"));
    const { services } = await openTestWindow();

    await expect(services.readSavedSettings()).rejects.toThrow(
      "Failed to fetch",
    );
  });

  it("sends nothing for the dataset once the server refused its settings", async () => {
    const clients = spyOnClients();
    clients.settings.mockRejectedValue(
      Object.assign(new Error("Forbidden"), { status: 403 }),
    );
    const { services } = await openTestWindow();

    await expect(CALLS.settings(services)).rejects.toThrow(
      "access to the dataset ended",
    );
    await expect(CALLS.save(services)).rejects.toThrow();

    expect(clients.save).not.toHaveBeenCalled();
  });
});

describe("searchAddress", () => {
  it("asks once for the text, country and language and returns the matches", async () => {
    const clients = spyOnClients();
    const { services } = await openTestWindow();

    expect(await services.searchAddress(SEARCH)).toStrictEqual([
      makeCandidate({ text: SEARCH.text }),
    ]);
    expect(clients.search.mock.calls).toStrictEqual([
      [
        {
          route: "geocode/search",
          body: { text: SEARCH.text, countryCode: "pe", lang: "en" },
          signal: expect.any(AbortSignal),
        },
      ],
    ]);
  });

  it.each([0, 403, 429])(
    "passes on a failed search with status %i unchanged, after one request",
    async (status) => {
      const clients = spyOnClients();
      const failure = new GeocodeRequestError(status, 15);
      clients.search.mockRejectedValue(failure);
      const { services } = await openTestWindow();

      await expect(services.searchAddress(SEARCH)).rejects.toBe(failure);
      expect(clients.search).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    {
      label: "the page cancels it",
      stop: ({ page }: { page: AbortController }) => {
        page.abort();
      },
    },
    {
      label: "the window closes",
      stop: ({ testWindow }: { testWindow: TestWindow }) => {
        testWindow.closeWindow();
      },
    },
    ...Object.entries(ENDINGS).map(([label, end]) => {
      return {
        label,
        stop: ({ testWindow }: { testWindow: TestWindow }) => {
          end(testWindow);
        },
      };
    }),
  ])("aborts the request when $label", async ({ stop }) => {
    const clients = spyOnClients();
    clients.search.mockReturnValue(new Promise<never>(() => {}));
    const testWindow = await openTestWindow();
    const page = new AbortController();
    const search = testWindow.services.searchAddress({
      ...SEARCH,
      signal: page.signal,
    });
    const outcome = expect(search).rejects.toThrow();

    stop({ page, testWindow });

    await outcome;
    expect(clients.search.mock.calls[0]![0].signal?.aborted).toBe(true);
  });
});

describe("saveSettings", () => {
  it("returns every field of the settings exactly as the save did", async () => {
    const clients = spyOnClients();
    const saved = makeWindowSettings();
    clients.save.mockResolvedValue(saved);
    const { services } = await openTestWindow();

    expect(await services.saveSettings(WINDOW_DRAFT)).toBe(saved);
    expect(clients.save.mock.calls).toStrictEqual([
      [{ ...WINDOW_DRAFT, canSend: expect.any(Function) }],
    ]);
  });

  it("passes on the server's refusal unchanged", async () => {
    const clients = spyOnClients();
    const refusal = Object.assign(new Error("Refused"), {
      hint: "column_not_in_dataset",
    });
    clients.save.mockRejectedValue(refusal);
    const { services } = await openTestWindow();

    await expect(services.saveSettings(WINDOW_DRAFT)).rejects.toBe(refusal);
    expect(clients.save).toHaveBeenCalledTimes(1);
  });

  it("finishes a save already sent when the window closes, so that it can be refreshed", async () => {
    const clients = spyOnClients();
    allowDatasetRead();
    const reply =
      Promise.withResolvers<ReturnType<typeof makeWindowSettings>>();
    clients.save.mockReturnValue(reply.promise);
    const { closeWindow, queryClient, services } = await openTestWindow();
    const settings = showQuery({
      queryClient,
      queryKey: LOCATED_KEYS.settings,
    });
    const save = services.saveSettings(WINDOW_DRAFT);

    closeWindow();
    reply.resolve(makeWindowSettings());

    expect(await save).toStrictEqual(makeWindowSettings());
    await services.refreshLocatedDataset();
    expect(settings.queryFn).toHaveBeenCalledTimes(2);
    settings.hide();
  });

  it("keeps a committed save apart from a refresh that fails after it", async () => {
    const clients = spyOnClients();
    const allowRead = allowDatasetRead();
    allowRead.mockRejectedValueOnce(new Error("Could not check access"));
    const { services } = await openTestWindow();

    await expect(services.saveSettings(WINDOW_DRAFT)).resolves.toBeDefined();
    await expect(services.refreshLocatedDataset()).rejects.toThrow(
      "Could not check access",
    );
    await expect(services.refreshLocatedDataset()).resolves.toBeUndefined();

    expect(clients.save).toHaveBeenCalledTimes(1);
  });
});
