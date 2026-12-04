import { ModalsProvider } from "@mantine/modals";
import { QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@/test-utils";
import { openPluginInstallWizard } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginInstallWizard/openPluginInstallWizard";
import { PluginInstallWizard } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginInstallWizard/PluginInstallWizard";
import {
  clickWizardButton,
  createWizardQueryClient,
  makeWizardManifestModule,
  WIZARD_CONTENT,
  WIZARD_INSTALLATION,
} from "./PluginInstallWizard.testFixtures";
import type { QueryClient } from "@tanstack/react-query";

type InstallOptions = {
  onSuccess: (installation: unknown) => void;
  onError: (error: Error) => void;
};

const mocks = vi.hoisted(() => {
  return {
    install: vi.fn(),
    installOptions: undefined as InstallOptions | undefined,
    notifySuccess: vi.fn(),
    notifyError: vi.fn(),
    contentImports: [] as unknown[],
    importPluginContentItem: vi.fn(),
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-id", slug: "workspace-slug" };
    },
  };
});
vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return { id: "user-id" };
    },
  };
});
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
          return [mocks.contentImports, false, {}];
        },
      },
    };
  },
);
vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/pluginContent/importPluginContentItem/importPluginContentItem",
  () => {
    return { importPluginContentItem: mocks.importPluginContentItem };
  },
);
vi.mock("@/lib/plugins/pluginIndexHelpers", () => {
  return {
    getPluginIndexEntry: () => {
      return {
        loadContentUrls: () => {
          return Promise.resolve({
            provinces: "/assets/mz-adm1.csv",
            districts: "/assets/mz-adm2.csv",
          });
        },
      };
    },
  };
});
vi.mock(
  "@/clients/plugins/PluginInstallationClient/PluginInstallationClient",
  () => {
    return {
      PluginInstallationClient: {
        QueryKeys: {
          getAll: () => {
            return ["PluginInstallationClient", "getAll"];
          },
        },
        useInstall: (options: InstallOptions) => {
          mocks.installOptions = options;
          return [mocks.install, false, {}];
        },
      },
    };
  },
);
vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/DataSlotBinding/DataSlotPanel/DataSlotPanel",
  () => {
    return {
      DataSlotPanel: () => {
        return null;
      },
    };
  },
);
vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/DataSlotBinding/useDataSlotDraftStatus",
  () => {
    return {
      useDataSlotDraftStatus: () => {
        return {
          source: undefined,
          isLoadingSource: false,
          status: undefined,
        };
      },
    };
  },
);
vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/DataSlotBinding/useDataSlotSourceOptions",
  () => {
    return {
      useDataSlotSourceOptions: () => {
        return { concepts: [], datasets: [], isLoading: false };
      },
    };
  },
);
vi.mock("@/utils/notifications/notify", () => {
  return {
    notifySuccess: mocks.notifySuccess,
    notifyError: mocks.notifyError,
  };
});

let queryClient: QueryClient;
let onClose: ReturnType<typeof vi.fn>;

function _makeContentManifest(): ReturnType<typeof makeWizardManifestModule> {
  return makeWizardManifestModule({
    permissions: [],
    contributes: {
      commands: [],
      menus: {},
      vizTypes: [],
      aiTools: [],
      content: WIZARD_CONTENT,
    },
  });
}

function _renderWizardWithContent(): void {
  render(
    <QueryClientProvider client={queryClient}>
      <PluginInstallWizard
        pluginName="Epidemiology"
        manifestModule={_makeContentManifest()}
        onClose={onClose}
      />
    </QueryClientProvider>,
  );
}

function _succeedInstall(): void {
  mocks.install.mockImplementation(() => {
    mocks.installOptions?.onSuccess(WIZARD_INSTALLATION);
  });
}

function _installFromContentStep(): void {
  _succeedInstall();
  clickWizardButton("Next");
  clickWizardButton("Install");
}

describe("PluginInstallWizard content imports and modal", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.install.mockReset();
    mocks.importPluginContentItem.mockReset();
    mocks.contentImports = [];
    queryClient = createWizardQueryClient();
    onClose = vi.fn();
  });

  describe("content", () => {
    it("lists every bundled dataset on the Content step, each checked to start with", () => {
      _renderWizardWithContent();

      clickWizardButton("Next");

      expect(
        screen.getByRole("heading", { name: "Datasets to import" }),
      ).toHaveFocus();
      expect(
        screen.getByRole("checkbox", { name: "Mozambique provinces" }),
      ).toBeChecked();
      expect(
        screen.getByRole("checkbox", { name: "Mozambique districts" }),
      ).toBeChecked();
    });

    it("disables a dataset the workspace already imported and says so", () => {
      mocks.contentImports = [{ contentId: "provinces", datasetId: "d-1" }];
      _renderWizardWithContent();

      clickWizardButton("Next");

      expect(
        screen.getByRole("checkbox", { name: "Mozambique provinces" }),
      ).toBeDisabled();
      expect(screen.getByText("Already in this workspace")).toBeInTheDocument();
    });

    it("imports only chosen datasets the workspace lacks, once installed", async () => {
      mocks.contentImports = [{ contentId: "provinces", datasetId: "d-1" }];
      mocks.importPluginContentItem.mockResolvedValue("d-2");
      _renderWizardWithContent();
      clickWizardButton("Next");

      _installFromContentStep();

      expect(await screen.findByText("Imported")).toBeInTheDocument();
      expect(mocks.importPluginContentItem).toHaveBeenCalledTimes(1);
      expect(mocks.importPluginContentItem).toHaveBeenCalledWith(
        expect.objectContaining({
          item: WIZARD_CONTENT[1],
          datasetName: "Mozambique districts",
          url: "/assets/mz-adm2.csv",
        }),
      );
    });

    it("imports nothing when every dataset is unchecked", () => {
      _renderWizardWithContent();
      clickWizardButton("Next");
      fireEvent.click(
        screen.getByRole("checkbox", { name: "Mozambique provinces" }),
      );
      fireEvent.click(
        screen.getByRole("checkbox", { name: "Mozambique districts" }),
      );

      _installFromContentStep();

      expect(screen.getByText("None")).toBeInTheDocument();
      expect(mocks.importPluginContentItem).not.toHaveBeenCalled();
    });

    it("shows why a dataset failed and imports it again with Retry", async () => {
      mocks.importPluginContentItem
        .mockRejectedValueOnce(new Error("permission denied"))
        .mockResolvedValue("d-2");
      _renderWizardWithContent();
      clickWizardButton("Next");
      _installFromContentStep();
      expect(await screen.findByText("permission denied")).toHaveAttribute(
        "lang",
        "en",
      );
      expect(screen.getByText("Failed")).toBeInTheDocument();

      clickWizardButton("Retry Mozambique provinces");

      await waitFor(() => {
        expect(screen.getAllByText("Imported")).toHaveLength(2);
      });
      expect(mocks.importPluginContentItem).toHaveBeenCalledTimes(3);
    });

    it("keeps Done disabled until the imports finish", async () => {
      let finishImport: (datasetId: string) => void = () => {};
      mocks.importPluginContentItem.mockImplementation(() => {
        return new Promise((resolve) => {
          finishImport = resolve;
        });
      });
      _renderWizardWithContent();
      clickWizardButton("Next");
      _installFromContentStep();
      await waitFor(() => {
        expect(mocks.importPluginContentItem).toHaveBeenCalledTimes(1);
      });
      expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();

      finishImport("d-1");
      await waitFor(() => {
        expect(mocks.importPluginContentItem).toHaveBeenCalledTimes(2);
      });
      finishImport("d-2");

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Done" })).toBeEnabled();
      });
    });
  });

  describe("opened in a modal", () => {
    const CLOSE_NAME = "Close";

    async function _openWizardAndStartImport(): Promise<
      (datasetId: string) => void
    > {
      let finishImport: (datasetId: string) => void = () => {};
      mocks.importPluginContentItem.mockImplementation(() => {
        return new Promise((resolve) => {
          finishImport = resolve;
        });
      });
      _succeedInstall();
      render(
        <QueryClientProvider client={queryClient}>
          <ModalsProvider>
            <div />
          </ModalsProvider>
        </QueryClientProvider>,
      );
      act(() => {
        openPluginInstallWizard({
          pluginName: "Mozambique",
          opener: document.body,
          headingId: "card-heading",
          manifestModule: _makeContentManifest(),
        });
      });
      fireEvent.click(await screen.findByRole("button", { name: "Next" }));
      clickWizardButton("Next");
      clickWizardButton("Install");
      await waitFor(() => {
        expect(mocks.importPluginContentItem).toHaveBeenCalledTimes(1);
      });
      return (datasetId) => {
        finishImport(datasetId);
      };
    }

    function _pressEscape(): void {
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    }

    it("cannot be closed while content imports run, and can be once they finish", async () => {
      const finishImport = await _openWizardAndStartImport();

      await waitFor(() => {
        expect(
          screen.queryByRole("button", { name: CLOSE_NAME }),
        ).not.toBeInTheDocument();
      });
      _pressEscape();
      expect(screen.getByRole("dialog")).toBeInTheDocument();

      finishImport("d-1");
      await waitFor(() => {
        expect(mocks.importPluginContentItem).toHaveBeenCalledTimes(2);
      });
      finishImport("d-2");

      await waitFor(() => {
        expect(
          screen.getByRole("button", { name: CLOSE_NAME }),
        ).toBeInTheDocument();
      });
      _pressEscape();
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      });
    });
  });
});
