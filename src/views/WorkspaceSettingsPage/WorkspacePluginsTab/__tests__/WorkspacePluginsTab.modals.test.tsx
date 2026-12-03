import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@/test-utils";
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
    contentImports: [] as unknown[],
    isLoadingContentImports: false,
    isFetchingContentImports: false,
    hasContentImportsError: false,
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
      return true;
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
              refetch: vi.fn(),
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
    return {
      uninstallPluginAndDeleteDatasets: vi.fn(() => {
        return Promise.resolve({
          deletedDatasetIds: [],
          refusedDatasetIds: [],
          incompleteDatasetIds: [],
          unreadDatasetIds: [],
        });
      }),
    };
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

describe("WorkspacePluginsTab modals and focus management", () => {
  beforeEach(() => {
    cleanup();
    queryClient = createPluginsTabQueryClient();
    mocks.entries = [];
    mocks.installations = [];
    mocks.contentImports = [];
    mocks.isLoadingContentImports = false;
    mocks.isFetchingContentImports = false;
    mocks.hasContentImportsError = false;
  });

  it("opens the uninstall modal, not a confirm, for an unavailable plugin that imported datasets", async () => {
    pushInstallationStub(mocks.installations, { pluginId: REMOVED_PLUGIN_ID });
    mocks.contentImports = [
      { contentId: "cases", pluginId: REMOVED_PLUGIN_ID, datasetId: "gone" },
    ];

    renderWorkspacePluginsTab(queryClient);

    const card = await screen.findByRole("region", { name: REMOVED_PLUGIN_ID });
    await waitFor(() => {
      expect(
        within(card).getByRole("button", { name: "Uninstall" }),
      ).toBeEnabled();
    });
    fireEvent.click(within(card).getByRole("button", { name: "Uninstall" }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(`Uninstall ${REMOVED_PLUGIN_ID}?`);
    expect(dialog).toHaveTextContent("Datasets it imported");
    expect(dialog).toHaveTextContent("1 more dataset you can't see stays.");
  });

  it.each([
    ["while the imports load", { isLoadingContentImports: true }],
    ["while the imports refetch", { isFetchingContentImports: true }],
    [
      "while the imports refetch after a failure",
      { isFetchingContentImports: true, hasContentImportsError: true },
    ],
  ] as const)(
    "keeps Uninstall disabled and opens no confirm %s",
    async (_label, state) => {
      pushInstallationStub(mocks.installations, {
        pluginId: REMOVED_PLUGIN_ID,
      });
      Object.assign(mocks, state);

      renderWorkspacePluginsTab(queryClient);

      const card = await screen.findByRole("region", {
        name: REMOVED_PLUGIN_ID,
      });
      const button = within(card).getByRole("button", { name: "Uninstall" });
      expect(button).toBeDisabled();
      fireEvent.click(button);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    },
  );

  it("enables Uninstall once the imports lookup is settled", async () => {
    pushInstallationStub(mocks.installations, { pluginId: REMOVED_PLUGIN_ID });

    renderWorkspacePluginsTab(queryClient);

    const card = await screen.findByRole("region", { name: REMOVED_PLUGIN_ID });
    expect(
      within(card).getByRole("button", { name: "Uninstall" }),
    ).toBeEnabled();
  });

  describe("the uninstall modal of a plugin that imported datasets", () => {
    async function _openUninstallModal(): Promise<HTMLElement> {
      const id = pushBundledPluginEntry(mocks.entries);
      pushInstallationStub(mocks.installations, { pluginId: id });
      mocks.contentImports = [
        { contentId: "cases", pluginId: "any", datasetId: "gone" },
      ];
      renderWorkspacePluginsTab(queryClient);
      const card = await screen.findByRole("region", { name: "Epidemiology" });
      const uninstallButton = within(card).getByRole("button", {
        name: "Uninstall",
      });
      // Safari and Firefox on macOS do not focus a button on click.
      fireEvent.click(uninstallButton);
      await screen.findByRole("dialog");
      return uninstallButton;
    }

    it("returns focus to the Uninstall button on Cancel", async () => {
      const uninstallButton = await _openUninstallModal();

      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

      await waitFor(() => {
        expect(uninstallButton).toHaveFocus();
      });
    });

    it("moves focus to the card heading after the plugin is uninstalled", async () => {
      const uninstallButton = await _openUninstallModal();

      fireEvent.click(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: "Uninstall",
        }),
      );

      await waitFor(() => {
        expect(
          screen.getByRole("heading", { name: "Epidemiology" }),
        ).toHaveFocus();
      });
      expect(uninstallButton).not.toHaveFocus();
    });
  });

  it("opens the install wizard, titled with the plugin's name, from Install", async () => {
    pushBundledPluginEntry(mocks.entries);
    renderWorkspacePluginsTab(queryClient);
    const card = await screen.findByRole("region", { name: "Epidemiology" });

    fireEvent.click(within(card).getByRole("button", { name: "Install" }));

    const wizard = await screen.findByRole("dialog", {
      name: "Install Epidemiology",
    });
    expect(
      within(wizard).getByRole("heading", { name: "About this plugin" }),
    ).toBeInTheDocument();
  });

  it("returns focus to the Install button when the wizard is closed without installing", async () => {
    pushBundledPluginEntry(mocks.entries);
    renderWorkspacePluginsTab(queryClient);
    const card = await screen.findByRole("region", { name: "Epidemiology" });
    const installButton = within(card).getByRole("button", { name: "Install" });
    // Safari and Firefox on macOS do not focus a button on click.
    fireEvent.click(installButton);
    await screen.findByRole("dialog", { name: "Install Epidemiology" });

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    await waitFor(() => {
      expect(installButton).toHaveFocus();
    });
  });

  it.each(["Close button", "Escape"])(
    "moves focus to the card heading when the wizard closes with %s after the Install button is gone",
    async (closeWith) => {
      const id = pushBundledPluginEntry(mocks.entries);
      const view = renderWorkspacePluginsTab(queryClient);
      const card = await screen.findByRole("region", { name: "Epidemiology" });
      const installButton = within(card).getByRole("button", {
        name: "Install",
      });
      // Safari and Firefox on macOS do not focus a button on click.
      fireEvent.click(installButton);
      await screen.findByRole("dialog", { name: "Install Epidemiology" });
      // The install lands: the card's Install button is replaced.
      pushInstallationStub(mocks.installations, { pluginId: id });
      view.rerender(<WorkspacePluginsTab />);
      await waitFor(() => {
        expect(installButton).not.toBeInTheDocument();
      });

      if (closeWith === "Escape") {
        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
      } else {
        fireEvent.click(screen.getByRole("button", { name: "Close" }));
      }

      await waitFor(() => {
        expect(
          screen.getByRole("heading", { name: "Epidemiology" }),
        ).toHaveFocus();
      });
    },
  );
});
