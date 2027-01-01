/** What the window must not read, save or look up. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { collectFromTestRows } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import {
  OTHER_ID,
  OTHER_WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import {
  COLLECT,
  spyOnClients,
  CALLS,
  CALL_NAMES,
  ENDINGS,
} from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/__tests__/createFindLocationsServices.clients.fixtures";
import {
  openTestWindow,
  resetTestWindow,
  WINDOW_DRAFT,
} from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/__tests__/createFindLocationsServices.fixtures";
import type { ClientName } from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/__tests__/createFindLocationsServices.clients.fixtures";
import type { FindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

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

describe.each(Object.keys(ENDINGS))("after %s", (ending) => {
  it.each(CALL_NAMES)("makes no %s call", async (name) => {
    const clients = spyOnClients();
    const testWindow = await openTestWindow();

    ENDINGS[ending]!(testWindow);

    await expect(CALLS[name](testWindow.services)).rejects.toThrow();
    expect(clients[name]).not.toHaveBeenCalled();
  });

  it.each(CALL_NAMES)("withholds a late %s reply", async (name) => {
    const clients = spyOnClients();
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
    const clients = spyOnClients();
    const { closeWindow, services } = await openTestWindow();

    closeWindow();

    await expect(CALLS[name](services)).rejects.toThrow();
    expect(clients[name]).not.toHaveBeenCalled();
  });

  it("withholds addresses still being collected", async () => {
    const clients = spyOnClients();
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
    const clients = spyOnClients();
    const { services } = await openTestWindow();

    await expect(call(services)).rejects.toThrow();
    expect(clients[name]).not.toHaveBeenCalled();
  });
});

describe("on the desktop", () => {
  it.each(["save", "search"] as const)(
    "refuses a %s without sending anything",
    async (name) => {
      const clients = spyOnClients();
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
      const clients = spyOnClients();
      const { services } = await openTestWindow();
      vi.stubGlobal("window", { __electrobunWebviewId: 1 });

      await expect(CALLS[name](services)).rejects.toThrow();
      expect(clients[name]).not.toHaveBeenCalled();
    },
  );
});
