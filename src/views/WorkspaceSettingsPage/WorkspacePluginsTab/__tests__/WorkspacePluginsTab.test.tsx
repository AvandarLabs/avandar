import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@/test-utils";
import {
  createPluginsTabQueryClient,
  DATA_SLOTS_AND_CONTENT_OVERRIDES,
  getButtonLabelsIn,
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
    canManage: true,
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
        useGetAll: () => {
          return [mocks.installations, false, { isError: false }];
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

describe("WorkspacePluginsTab", () => {
  beforeEach(() => {
    cleanup();
    queryClient = createPluginsTabQueryClient();
    mocks.entries = [];
    mocks.installations = [];
    mocks.canManage = true;
  });

  it("offers Install for a bundled plugin the workspace lacks", async () => {
    pushBundledPluginEntry(mocks.entries);

    renderWorkspacePluginsTab(queryClient);

    const card = await screen.findByRole("region", { name: "Epidemiology" });
    expect(
      within(card).getByText("Charts disease spread."),
    ).toBeInTheDocument();
    expect(within(card).getByText("Not installed")).toBeInTheDocument();
    expect(getButtonLabelsIn(card)).toEqual(["See more", "Install"]);
  });

  it("offers Disable and Uninstall for an installed plugin", async () => {
    const id = pushBundledPluginEntry(mocks.entries);
    pushInstallationStub(mocks.installations, { pluginId: id });

    renderWorkspacePluginsTab(queryClient);

    const card = await screen.findByRole("region", { name: "Epidemiology" });
    expect(within(card).getByText("Installed")).toBeInTheDocument();
    expect(getButtonLabelsIn(card)).toEqual([
      "See more",
      "Disable",
      "Uninstall",
    ]);
  });

  it("starts a bundled plugin's card collapsed, hiding what it adds", async () => {
    pushBundledPluginEntry(mocks.entries);

    renderWorkspacePluginsTab(queryClient);

    const card = await screen.findByRole("region", { name: "Epidemiology" });
    expect(
      within(card).getByRole("button", { name: "See more" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(
      within(card).queryByRole("heading", { name: "What it adds" }),
    ).not.toBeInTheDocument();
  });

  it("lists a toolbar command by the title in the plugin's own strings once expanded", async () => {
    pushBundledPluginEntry(mocks.entries);

    renderWorkspacePluginsTab(queryClient);

    const card = await screen.findByRole("region", { name: "Epidemiology" });
    fireEvent.click(within(card).getByRole("button", { name: "See more" }));
    expect(
      await within(card).findByText("Data Explorer toolbar: Linear regression"),
    ).toBeInTheDocument();
  });

  it("offers only Uninstall for an install whose plugin is no longer bundled", async () => {
    pushInstallationStub(mocks.installations, { pluginId: REMOVED_PLUGIN_ID });

    renderWorkspacePluginsTab(queryClient);

    const card = await screen.findByRole("region", { name: REMOVED_PLUGIN_ID });
    expect(within(card).getByText("Unavailable")).toBeInTheDocument();
    expect(getButtonLabelsIn(card)).toEqual(["Uninstall"]);
  });

  it("says so when this deployment bundles no plugins", async () => {
    renderWorkspacePluginsTab(queryClient);

    expect(
      await screen.findByText("No plugins are available in this deployment."),
    ).toBeInTheDocument();
  });

  describe("an installed plugin with data slots and content", () => {
    it("lists the records it reads and the datasets it includes once installed", async () => {
      const id = pushBundledPluginEntry(mocks.entries, {
        manifestOverrides: DATA_SLOTS_AND_CONTENT_OVERRIDES,
      });
      pushInstallationStub(mocks.installations, {
        pluginId: id,
        grantedPermissions: ["data:slots"],
      });

      renderWorkspacePluginsTab(queryClient);

      const card = await screen.findByRole("region", { name: "Epidemiology" });
      expect(
        within(card).getByRole("heading", { name: "Records it reads" }),
      ).toBeInTheDocument();
      expect(
        within(card).getByRole("heading", { name: "Datasets it includes" }),
      ).toBeInTheDocument();
    });

    it("leaves both out before the plugin is installed", async () => {
      pushBundledPluginEntry(mocks.entries, {
        manifestOverrides: DATA_SLOTS_AND_CONTENT_OVERRIDES,
      });

      renderWorkspacePluginsTab(queryClient);

      const card = await screen.findByRole("region", { name: "Epidemiology" });
      expect(
        within(card).queryByRole("heading", { name: "Records it reads" }),
      ).not.toBeInTheDocument();
      expect(
        within(card).queryByRole("heading", { name: "Datasets it includes" }),
      ).not.toBeInTheDocument();
    });
  });

  it("disables the actions for users who cannot manage plugins", async () => {
    mocks.canManage = false;
    pushBundledPluginEntry(mocks.entries);

    renderWorkspacePluginsTab(queryClient);

    const card = await screen.findByRole("region", { name: "Epidemiology" });
    expect(
      within(card).getByRole("button", { name: "Install" }),
    ).toBeDisabled();
  });
});
