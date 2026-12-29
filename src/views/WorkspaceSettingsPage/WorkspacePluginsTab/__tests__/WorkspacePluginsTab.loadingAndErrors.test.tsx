import { beforeEach, describe, expect, it, vi } from "vitest";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { cleanup, screen, within } from "@/test-utils";
import {
  createPluginsTabQueryClient,
  pushBundledPluginEntry,
  pushInstallationStub,
  REMOVED_PLUGIN_ID,
  renderWorkspacePluginsTab,
} from "./WorkspacePluginsTab.testFixtures";
import type { PluginIndexEntry } from "@/lib/plugins/PluginIndex.types";
import type { QueryClient } from "@tanstack/react-query";

const mocks = vi.hoisted(() => {
  return {
    entries: [] as unknown[],
    installations: [] as unknown[],
    getAllArguments: [] as unknown[],
    canManage: true,
    isLoadingInstallations: false,
    hasInstallationsError: false,
    hasInstallationsData: true,
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-id", slug: "workspace-slug" };
    },
  };
});
vi.mock("@/hooks/permissions/useHasPermission/useHasPermission", () => {
  return {
    useHasPermission: () => {
      return mocks.canManage;
    },
  };
});
vi.mock(
  "@/clients/plugins/PluginInstallationClient/PluginInstallationClient",
  () => {
    const useMutationStub = () => {
      return [vi.fn(), false];
    };
    return {
      PluginInstallationClient: {
        QueryKeys: {
          getAll: () => {
            return ["PluginInstallationClient", "getAll"];
          },
        },
        useGetAll: (argument: unknown) => {
          mocks.getAllArguments.push(argument);
          return [
            mocks.hasInstallationsData ? mocks.installations : undefined,
            mocks.isLoadingInstallations,
            { isError: mocks.hasInstallationsError },
          ];
        },
        useInstall: useMutationStub,
        useUpdate: useMutationStub,
        useDelete: useMutationStub,
      },
    };
  },
);
vi.mock("@/lib/plugins/pluginIndexHelpers", () => {
  return {
    getBundledPluginEntries: () => {
      return mocks.entries;
    },
    getPluginIndexEntry: (pluginId: string) => {
      return (mocks.entries as PluginIndexEntry[]).find((entry) => {
        return entry.id === pluginId;
      });
    },
  };
});
vi.mock("@/clients/ontology/ConceptClient", () => {
  return {
    ConceptClient: {
      useGetAll: () => {
        return [[], false, {}];
      },
    },
  };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return {
    ConceptAttributeClient: {
      useGetAll: () => {
        return [[], false, {}];
      },
    },
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      QueryKeys: {
        getAll: () => {
          return ["DatasetClient", "getAll"];
        },
      },
      useGetAll: () => {
        return [[], false, {}];
      },
    },
  };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      useGetAll: () => {
        return [[], false, {}];
      },
    },
  };
});
vi.mock(
  "@/lib/pluginDataSlots/checkDataSlotBinding/checkDataSlotBinding",
  () => {
    return { checkDataSlotBinding: vi.fn() };
  },
);
vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/pluginContent/importPluginContentItem/importPluginContentItem",
  () => {
    return { importPluginContentItem: vi.fn() };
  },
);
vi.mock(
  "@/clients/plugins/PluginContentImportClient/PluginContentImportClient",
  () => {
    return {
      PluginContentImportClient: {
        QueryKeys: {
          getAll: () => {
            return ["PluginContentImportClient", "getAll"];
          },
        },
        useGetAll: () => {
          return [
            [],
            false,
            { isFetching: false, isError: false, refetch: vi.fn() },
          ];
        },
      },
    };
  },
);
vi.mock(
  "@/clients/plugins/PluginDataSlotBindingClient/PluginDataSlotBindingClient",
  () => {
    return {
      PluginDataSlotBindingClient: {
        QueryKeys: {
          getAll: () => {
            return ["PluginDataSlotBindingClient", "getAll"];
          },
        },
        useGetAll: () => {
          return [[], false, {}];
        },
        useDelete: () => {
          return [vi.fn(), false, {}];
        },
      },
    };
  },
);
vi.mock("@/lib/pluginDataSlots/loadDataSlotSource/loadDataSlotSource", () => {
  return { loadDataSlotSource: vi.fn() };
});
vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return { id: "user-id" };
    },
  };
});
vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/uninstallPluginAndDeleteDatasets/uninstallPluginAndDeleteDatasets",
  () => {
    return { uninstallPluginAndDeleteDatasets: vi.fn() };
  },
);
vi.mock("@/utils/notifications/notify", () => {
  return {
    notifySuccess: vi.fn(),
    notifyWarning: vi.fn(),
    notifyError: vi.fn(),
  };
});
vi.mock("@/utils/Logger", () => {
  return { Logger: { error: vi.fn() } };
});

let queryClient: QueryClient;

describe("WorkspacePluginsTab loading, errors, accessibility, and caching", () => {
  beforeEach(() => {
    cleanup();
    queryClient = createPluginsTabQueryClient();
    mocks.entries = [];
    mocks.installations = [];
    mocks.getAllArguments = [];
    mocks.canManage = true;
    mocks.isLoadingInstallations = false;
    mocks.hasInstallationsError = false;
    mocks.hasInstallationsData = true;
  });

  it("still lists the plugins that loaded when another fails to load", async () => {
    pushBundledPluginEntry(mocks.entries);
    mocks.entries.push({
      id: "avandar.broken",
      loadManifest: () => {
        return Promise.reject(new Error("chunk failed"));
      },
    });

    renderWorkspacePluginsTab(queryClient);

    expect(
      await screen.findByRole("region", { name: "Epidemiology" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Some plugins could not be loaded/),
    ).toBeInTheDocument();
  });

  it("names each card by its heading", async () => {
    pushBundledPluginEntry(mocks.entries);

    renderWorkspacePluginsTab(queryClient);

    const card = await screen.findByRole("region", { name: "Epidemiology" });
    expect(
      within(card).getByRole("heading", { level: 5, name: "Epidemiology" }),
    ).toBeInTheDocument();
  });

  it("describes every action by its plugin, so a screen reader hears which plugin Install applies to", async () => {
    const id = pushBundledPluginEntry(mocks.entries);
    pushInstallationStub(mocks.installations, { pluginId: id });

    renderWorkspacePluginsTab(queryClient);

    const card = await screen.findByRole("region", { name: "Epidemiology" });
    within(card)
      .getAllByRole("button")
      .forEach((button) => {
        expect(button).toHaveAccessibleDescription("Epidemiology");
      });
  });

  it("announces that plugins are loading", () => {
    mocks.isLoadingInstallations = true;

    renderWorkspacePluginsTab(queryClient);

    expect(
      screen.getByRole("status", { name: "Loading plugins" }),
    ).toBeInTheDocument();
  });

  it("shows an error and no plugin cards when the workspace's installs fail to load", async () => {
    pushBundledPluginEntry(mocks.entries);
    mocks.hasInstallationsError = true;
    mocks.hasInstallationsData = false;

    renderWorkspacePluginsTab(queryClient);

    expect(
      await screen.findByText(/Could not load this workspace's plugins/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Install" }),
    ).not.toBeInTheDocument();
  });

  it("keeps showing the cached plugin cards when a background refetch of the installs fails", async () => {
    const id = pushBundledPluginEntry(mocks.entries);
    pushInstallationStub(mocks.installations, { pluginId: id });
    mocks.hasInstallationsError = true;

    renderWorkspacePluginsTab(queryClient);

    const card = await screen.findByRole("region", { name: "Epidemiology" });
    expect(within(card).getByText("Installed")).toBeInTheDocument();
    expect(
      screen.queryByText(/Could not load this workspace's plugins/),
    ).not.toBeInTheDocument();
  });

  it("explains on an unavailable card why only Uninstall is offered", async () => {
    pushInstallationStub(mocks.installations, { pluginId: REMOVED_PLUGIN_ID });

    renderWorkspacePluginsTab(queryClient);

    const card = await screen.findByRole("region", { name: REMOVED_PLUGIN_ID });
    expect(
      within(card).getByText(
        "No longer included in this deployment. Uninstall to remove it from this workspace.",
      ),
    ).toBeInTheDocument();
  });

  it("does not call a bundled plugin unavailable", async () => {
    pushBundledPluginEntry(mocks.entries);

    renderWorkspacePluginsTab(queryClient);

    await screen.findByRole("region", { name: "Epidemiology" });
    expect(
      screen.queryByText(/No longer included in this deployment/),
    ).not.toBeInTheDocument();
  });

  it("tells users who cannot manage plugins why the actions are disabled", async () => {
    mocks.canManage = false;
    pushBundledPluginEntry(mocks.entries);

    renderWorkspacePluginsTab(queryClient);

    await screen.findByRole("region", { name: "Epidemiology" });
    expect(
      screen.getByText(
        "You do not have permission to manage plugins. Ask a workspace admin to make changes.",
      ),
    ).toBeInTheDocument();
  });

  it("shows no permission note to users who can manage plugins", async () => {
    pushBundledPluginEntry(mocks.entries);

    renderWorkspacePluginsTab(queryClient);

    await screen.findByRole("region", { name: "Epidemiology" });
    expect(
      screen.queryByText(/You do not have permission to manage plugins/),
    ).not.toBeInTheDocument();
  });

  it("still renders a card whose manifest icon is not a component", async () => {
    // JSON persistence turns a component into `{}`, which React cannot render.
    pushBundledPluginEntry(mocks.entries, { icons: { "chart-dots": {} } });

    renderWorkspacePluginsTab(queryClient);

    expect(
      await screen.findByRole("region", { name: "Epidemiology" }),
    ).toBeInTheDocument();
  });

  it("keeps the bundled manifests out of the persisted query cache", async () => {
    pushBundledPluginEntry(mocks.entries);

    renderWorkspacePluginsTab(queryClient);
    await screen.findByRole("region", { name: "Epidemiology" });

    const queries = queryClient.getQueryCache().getAll();
    expect(queries).toHaveLength(1);
    expect(queries[0]?.meta).toEqual({ persist: false });
  });

  it("refetches the installs of this workspace every time the tab mounts", async () => {
    pushBundledPluginEntry(mocks.entries);

    renderWorkspacePluginsTab(queryClient);
    await screen.findByRole("region", { name: "Epidemiology" });

    expect(mocks.getAllArguments[0]).toEqual({
      where: { workspace_id: { eq: "workspace-id" } },
      useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
    });
  });
});
