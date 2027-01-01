/** What the window reads, saves and looks up, and when it must not. */
import { where } from "@avandar/utils";
import { QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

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

import { GeocodeRequestError } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { APIClient } from "@/clients/APIClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodingAllowanceClient } from "@/clients/datasets/GeocodingAllowanceClient/GeocodingAllowanceClient";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import {
  makeCandidate,
  TEST_COLUMNS,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { collectFromTestRows } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import {
  allowDatasetRead,
  LOCATED_ID,
  LOCATED_KEYS,
  OTHER_ID,
  OTHER_WORKSPACE_ID,
  OWNER_ID,
  showQuery,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import {
  makeWindowSettings,
  openTestWindow,
  OTHER_USER_ID,
  resetTestWindow,
  WINDOW_DRAFT,
} from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/__tests__/createFindLocationsServices.fixtures";
import type { TestWindow } from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/__tests__/createFindLocationsServices.fixtures";
import type { FindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

const SEARCH = {
  text: "San Isidro, Lima, Peru",
  countryCode: "pe",
  language: "en",
};
const COLLECT = {
  workspaceId: WORKSPACE_ID,
  datasetId: LOCATED_ID,
  addressColumnOriginalNames: ["street", "district", "city"],
  countryName: "Peru",
  onlyMissing: false,
};

/** Every client call behind the window, answering until a test changes it. */
function _spyOnClients() {
  return {
    columns: vi
      .spyOn(DatasetColumnClient, "getAll")
      .mockImplementation(async () => {
        return [...TEST_COLUMNS];
      }),
    allowance: vi
      .spyOn(GeocodingAllowanceClient, "get")
      .mockImplementation(async () => {
        return { monthlyAllowance: 500, usedThisMonth: 1, remaining: 499 };
      }),
    chains: vi
      .spyOn(WorkspaceQuerySession, "collectAddressChains")
      .mockImplementation(async (options) => {
        return collectFromTestRows(options);
      }),
    save: vi
      .spyOn(DatasetGeocodingBindingClient, "save")
      .mockImplementation(async () => {
        return makeWindowSettings();
      }),
    search: vi.spyOn(APIClient, "post").mockImplementation(async () => {
      return { candidates: [makeCandidate({ text: SEARCH.text })] };
    }),
  };
}

type ClientName = keyof ReturnType<typeof _spyOnClients>;

/** Each call of the window that reaches a client, by that client. */
const CALLS: Record<
  ClientName,
  (services: FindLocationsServices) => Promise<unknown>
> = {
  columns: (services) => {
    return services.getDatasetColumns({ datasetId: LOCATED_ID });
  },
  allowance: (services) => {
    return services.getAllowance({ workspaceId: WORKSPACE_ID });
  },
  chains: (services) => {
    return services.collectAddressChains(COLLECT);
  },
  save: (services) => {
    return services.saveSettings(WINDOW_DRAFT);
  },
  search: (services) => {
    return services.searchAddress(SEARCH);
  },
};
const CALL_NAMES = Object.keys(CALLS) as ClientName[];

/** What can end the window's right to ask while it is open. */
const ENDINGS: Record<string, (testWindow: TestWindow) => void> = {
  "another person signed in": () => {
    LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID);
    JobSession.observe("SIGNED_IN", OTHER_USER_ID);
  },
  "another sign-in began": () => {
    JobSession.beginTransition();
  },
  "the person signed out": () => {
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    JobSession.observe("SIGNED_OUT", undefined);
  },
  "access to the dataset was lost": () => {
    LocationReadScope.revoke(LOCATED_ID);
  },
  "access to the workspace was lost": () => {
    LocationReadScope.revokeWorkspace(WORKSPACE_ID);
  },
};

afterEach(() => {
  resetTestWindow();
});

describe("getDatasetColumns", () => {
  it("reads the dataset's columns from the server", async () => {
    const clients = _spyOnClients();
    const { services } = await openTestWindow();

    expect(
      await services.getDatasetColumns({ datasetId: LOCATED_ID }),
    ).toStrictEqual(TEST_COLUMNS);
    expect(clients.columns).toHaveBeenCalledWith(
      where("dataset_id", "eq", LOCATED_ID),
    );
  });

  it("sends nothing for the dataset once the server refused its columns", async () => {
    const clients = _spyOnClients();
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
    const clients = _spyOnClients();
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

describe("searchAddress", () => {
  it("asks once for the text, country and language and returns the matches", async () => {
    const clients = _spyOnClients();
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
      const clients = _spyOnClients();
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
    const clients = _spyOnClients();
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
    const clients = _spyOnClients();
    const saved = makeWindowSettings();
    clients.save.mockResolvedValue(saved);
    const { services } = await openTestWindow();

    expect(await services.saveSettings(WINDOW_DRAFT)).toBe(saved);
    expect(clients.save.mock.calls).toStrictEqual([
      [{ ...WINDOW_DRAFT, canSend: expect.any(Function) }],
    ]);
  });

  it("passes on the server's refusal unchanged", async () => {
    const clients = _spyOnClients();
    const refusal = Object.assign(new Error("Refused"), {
      hint: "column_not_in_dataset",
    });
    clients.save.mockRejectedValue(refusal);
    const { services } = await openTestWindow();

    await expect(services.saveSettings(WINDOW_DRAFT)).rejects.toBe(refusal);
    expect(clients.save).toHaveBeenCalledTimes(1);
  });

  it("finishes a save already sent when the window closes, so that it can be refreshed", async () => {
    const clients = _spyOnClients();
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
    const clients = _spyOnClients();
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

describe.each(Object.keys(ENDINGS))("after %s", (ending) => {
  it.each(CALL_NAMES)("makes no %s call", async (name) => {
    const clients = _spyOnClients();
    const testWindow = await openTestWindow();

    ENDINGS[ending]!(testWindow);

    await expect(CALLS[name](testWindow.services)).rejects.toThrow();
    expect(clients[name]).not.toHaveBeenCalled();
  });

  it.each(CALL_NAMES)("withholds a late %s reply", async (name) => {
    const clients = _spyOnClients();
    const reply = Promise.withResolvers<never>();
    clients[name].mockReturnValue(reply.promise);
    const testWindow = await openTestWindow();
    const call = CALLS[name](testWindow.services);
    const outcome = expect(call).rejects.toThrow();

    ENDINGS[ending]!(testWindow);
    reply.resolve([] as never);

    await outcome;
    expect(clients[name]).toHaveBeenCalledTimes(1);
  });
});

describe("after the window closed", () => {
  it.each(CALL_NAMES)("makes no %s call", async (name) => {
    const clients = _spyOnClients();
    const { closeWindow, services } = await openTestWindow();

    closeWindow();

    await expect(CALLS[name](services)).rejects.toThrow();
    expect(clients[name]).not.toHaveBeenCalled();
  });

  it("withholds addresses still being collected", async () => {
    const clients = _spyOnClients();
    const reply = Promise.withResolvers<never>();
    clients.chains.mockReturnValue(reply.promise);
    const { closeWindow, services } = await openTestWindow();
    const outcome = expect(CALLS.chains(services)).rejects.toThrow();

    closeWindow();
    reply.resolve(collectFromTestRows(COLLECT) as never);

    await outcome;
  });
});

describe("a call for something the window was not opened for", () => {
  it.each<{
    label: string;
    name: ClientName;
    call: (services: FindLocationsServices) => Promise<unknown>;
  }>([
    {
      label: "another dataset's columns",
      name: "columns",
      call: (services) => {
        return services.getDatasetColumns({ datasetId: OTHER_ID });
      },
    },
    {
      label: "another workspace's lookups left",
      name: "allowance",
      call: (services) => {
        return services.getAllowance({ workspaceId: OTHER_WORKSPACE_ID });
      },
    },
    {
      label: "another dataset's addresses",
      name: "chains",
      call: (services) => {
        return services.collectAddressChains({
          ...COLLECT,
          datasetId: OTHER_ID,
        });
      },
    },
    {
      label: "another dataset's settings",
      name: "save",
      call: (services) => {
        return services.saveSettings({ ...WINDOW_DRAFT, datasetId: OTHER_ID });
      },
    },
  ])("is refused for $label", async ({ name, call }) => {
    const clients = _spyOnClients();
    const { services } = await openTestWindow();

    await expect(call(services)).rejects.toThrow();
    expect(clients[name]).not.toHaveBeenCalled();
  });
});

describe("on the desktop", () => {
  it.each(["save", "search"] as const)(
    "refuses a %s without sending anything",
    async (name) => {
      const clients = _spyOnClients();
      const callIpcExecute = vi.fn();
      const { services } = await openTestWindow({ callIpcExecute });

      await expect(CALLS[name](services)).rejects.toThrow();
      expect(clients[name]).not.toHaveBeenCalled();
      expect(callIpcExecute).not.toHaveBeenCalled();
    },
  );

  it.each(["save", "search"] as const)(
    "refuses a %s while the desktop app is still loading its bridge",
    async (name) => {
      const clients = _spyOnClients();
      const { services } = await openTestWindow();
      vi.stubGlobal("window", { __electrobunWebviewId: 1 });

      await expect(CALLS[name](services)).rejects.toThrow();
      expect(clients[name]).not.toHaveBeenCalled();
    },
  );
});
