import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@/test-utils";
import { WorkspacePluginsTab } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/WorkspacePluginsTab";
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
    canManage: true,
    contentImports: [] as unknown[],
    isLoadingContentImports: false,
    isFetchingContentImports: false,
    hasContentImportsError: false,
    refetchContentImports: vi.fn(),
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
            mocks.contentImports,
            mocks.isLoadingContentImports,
            {
              isFetching: mocks.isFetchingContentImports,
              isError: mocks.hasContentImportsError,
              refetch: mocks.refetchContentImports,
            },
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

describe("WorkspacePluginsTab content imports", () => {
  beforeEach(() => {
    cleanup();
    queryClient = createPluginsTabQueryClient();
    mocks.entries = [];
    mocks.installations = [];
    mocks.canManage = true;
    mocks.contentImports = [];
    mocks.isLoadingContentImports = false;
    mocks.isFetchingContentImports = false;
    mocks.hasContentImportsError = false;
    mocks.refetchContentImports.mockReset();
  });

  describe("when the imports fail to load", () => {
    const LOOKUP_ERROR =
      "We could not check whether this plugin imported datasets.";

    beforeEach(() => {
      mocks.hasContentImportsError = true;
    });

    it("says the lookup failed, in an alert on the card", async () => {
      pushInstallationStub(mocks.installations, {
        pluginId: REMOVED_PLUGIN_ID,
      });

      renderWorkspacePluginsTab(queryClient);

      const card = await screen.findByRole("region", {
        name: REMOVED_PLUGIN_ID,
      });
      expect(within(card).getByRole("alert")).toHaveTextContent(LOOKUP_ERROR);
    });

    it("asks for the imports again when Retry is pressed", async () => {
      pushInstallationStub(mocks.installations, {
        pluginId: REMOVED_PLUGIN_ID,
      });
      renderWorkspacePluginsTab(queryClient);
      const card = await screen.findByRole("region", {
        name: REMOVED_PLUGIN_ID,
      });

      fireEvent.click(within(card).getByRole("button", { name: "Retry" }));

      expect(mocks.refetchContentImports).toHaveBeenCalledTimes(1);
    });

    it("keeps Uninstall enabled", async () => {
      pushInstallationStub(mocks.installations, {
        pluginId: REMOVED_PLUGIN_ID,
      });

      renderWorkspacePluginsTab(queryClient);

      const card = await screen.findByRole("region", {
        name: REMOVED_PLUGIN_ID,
      });
      expect(
        within(card).getByRole("button", { name: "Uninstall" }),
      ).toBeEnabled();
    });

    it("confirms an uninstall that keeps every dataset, never opening the dataset modal", async () => {
      pushInstallationStub(mocks.installations, {
        pluginId: REMOVED_PLUGIN_ID,
      });
      // A restored cache may still list imports after a failed refetch.
      mocks.contentImports = [
        { contentId: "cases", pluginId: REMOVED_PLUGIN_ID, datasetId: "d1" },
      ];
      renderWorkspacePluginsTab(queryClient);
      const card = await screen.findByRole("region", {
        name: REMOVED_PLUGIN_ID,
      });

      fireEvent.click(within(card).getByRole("button", { name: "Uninstall" }));

      const dialog = await screen.findByRole("dialog");
      expect(dialog).toHaveTextContent(`Uninstall ${REMOVED_PLUGIN_ID}?`);
      expect(dialog).toHaveTextContent(
        "We could not check for datasets this plugin imported.",
      );
      expect(dialog).toHaveTextContent(
        "If you uninstall it now, every dataset it imported is kept.",
      );
      expect(dialog).not.toHaveTextContent("Datasets it imported");
    });

    it("shows no alert to a user who cannot manage plugins", async () => {
      mocks.canManage = false;
      pushInstallationStub(mocks.installations, {
        pluginId: REMOVED_PLUGIN_ID,
      });

      renderWorkspacePluginsTab(queryClient);

      const card = await screen.findByRole("region", {
        name: REMOVED_PLUGIN_ID,
      });
      expect(within(card).queryByRole("alert")).not.toBeInTheDocument();
    });

    it("shows no alert on a plugin that is not installed", async () => {
      pushBundledPluginEntry(mocks.entries);

      renderWorkspacePluginsTab(queryClient);

      const card = await screen.findByRole("region", { name: "Epidemiology" });
      expect(within(card).queryByRole("alert")).not.toBeInTheDocument();
    });

    it("ties Retry to the plugin it belongs to", async () => {
      pushInstallationStub(mocks.installations, {
        pluginId: REMOVED_PLUGIN_ID,
      });

      renderWorkspacePluginsTab(queryClient);

      const card = await screen.findByRole("region", {
        name: REMOVED_PLUGIN_ID,
      });
      expect(
        within(card).getByRole("button", { name: "Retry" }),
      ).toHaveAccessibleDescription(REMOVED_PLUGIN_ID);
    });

    it("keeps the alert, Retry loading and Uninstall disabled while the retry runs", async () => {
      pushInstallationStub(mocks.installations, {
        pluginId: REMOVED_PLUGIN_ID,
      });
      const { rerender } = renderWorkspacePluginsTab(queryClient);
      const card = await screen.findByRole("region", {
        name: REMOVED_PLUGIN_ID,
      });

      // A query with no data drops its error as soon as the retry starts.
      mocks.hasContentImportsError = false;
      mocks.isFetchingContentImports = true;
      rerender(<WorkspacePluginsTab />);

      expect(within(card).getByRole("alert")).toHaveTextContent(LOOKUP_ERROR);
      expect(
        within(card).getByRole("button", { name: "Retry" }),
      ).toHaveAttribute("data-loading", "true");
      expect(within(card).getByRole("status")).toHaveTextContent(
        "Checking for datasets this plugin imported.",
      );
      expect(
        within(card).getByRole("button", { name: "Uninstall" }),
      ).toBeDisabled();
    });

    it("moves focus to the status when Retry is pressed", async () => {
      pushInstallationStub(mocks.installations, {
        pluginId: REMOVED_PLUGIN_ID,
      });
      renderWorkspacePluginsTab(queryClient);
      const card = await screen.findByRole("region", {
        name: REMOVED_PLUGIN_ID,
      });

      fireEvent.click(within(card).getByRole("button", { name: "Retry" }));

      expect(within(card).getByRole("status")).toHaveFocus();
    });

    it("drops the alert and announces the recovery once the retry succeeds", async () => {
      pushInstallationStub(mocks.installations, {
        pluginId: REMOVED_PLUGIN_ID,
      });
      const { rerender } = renderWorkspacePluginsTab(queryClient);
      const card = await screen.findByRole("region", {
        name: REMOVED_PLUGIN_ID,
      });
      mocks.hasContentImportsError = false;
      mocks.isFetchingContentImports = true;
      rerender(<WorkspacePluginsTab />);

      mocks.isFetchingContentImports = false;
      rerender(<WorkspacePluginsTab />);

      expect(within(card).queryByRole("alert")).not.toBeInTheDocument();
      expect(within(card).getByRole("status")).toHaveTextContent(
        "We checked for datasets this plugin imported.",
      );
      expect(
        within(card).getByRole("button", { name: "Uninstall" }),
      ).toBeEnabled();
    });
  });
});
