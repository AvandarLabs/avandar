import { QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@/test-utils";
import { PluginInstallWizard } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginInstallWizard/PluginInstallWizard";
import {
  clickWizardButton,
  createWizardQueryClient,
  makeWizardDraft,
  makeWizardManifestModule,
  WIZARD_DATA_SLOTS,
  WIZARD_INSTALLATION,
} from "./PluginInstallWizard.testFixtures";
import type { PluginDataSlotBinding } from "$/models/PluginDataSlotBinding/PluginDataSlotBinding";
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
          return Promise.resolve({});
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
// The panel has its own tests. This stand-in binds its slot in one click.
vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/DataSlotBinding/DataSlotPanel/DataSlotPanel",
  () => {
    return {
      DataSlotPanel: (props: {
        slotId: string;
        slotTitle: string;
        onDraftChange: (draft: PluginDataSlotBinding.Draft) => void;
      }) => {
        return (
          <button
            type="button"
            onClick={() => {
              props.onDraftChange(makeWizardDraft(props.slotId));
            }}
          >
            {`Bind ${props.slotTitle}`}
          </button>
        );
      },
    };
  },
);
// A draft counts as complete as soon as there is one.
vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/DataSlotBinding/useDataSlotDraftStatus",
  () => {
    return {
      useDataSlotDraftStatus: (options: { draft: unknown }) => {
        return {
          source: undefined,
          isLoadingSource: false,
          status:
            options.draft === undefined
              ? undefined
              : { kind: "bound", fieldsByAttributeKey: {} },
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
        return {
          concepts: [{ id: "concept-deaths", name: "Measles deaths" }],
          datasets: [],
          isLoading: false,
        };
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

function _renderWizard(manifestModule = makeWizardManifestModule()): void {
  render(
    <QueryClientProvider client={queryClient}>
      <PluginInstallWizard
        pluginName="Epidemiology"
        manifestModule={manifestModule}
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

describe("PluginInstallWizard", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.install.mockReset();
    mocks.importPluginContentItem.mockReset();
    mocks.contentImports = [];
    queryClient = createWizardQueryClient();
    onClose = vi.fn();
  });

  it("opens on Review with the plugin's version, license, and additions", () => {
    _renderWizard();

    expect(
      screen.getByRole("heading", { name: "About this plugin" }),
    ).toHaveFocus();
    expect(
      screen.getByText("avandar · version 1.2.0 · MIT license"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Data Explorer toolbar: Linear regression"),
    ).toBeInTheDocument();
  });

  it("marks only Review and Confirm in the stepper for a plugin with no data slots or content", () => {
    _renderWizard();

    expect(screen.getByText("Review")).toBeInTheDocument();
    expect(screen.getByText("Confirm")).toBeInTheDocument();
    expect(screen.queryByText("Records")).not.toBeInTheDocument();
    expect(screen.queryByText("Datasets")).not.toBeInTheDocument();
  });

  it("moves focus to the Summary heading when Next is pressed on Review", () => {
    _renderWizard();

    clickWizardButton("Next");

    expect(screen.getByRole("heading", { name: "Summary" })).toHaveFocus();
  });

  it("moves focus back to the Review heading when Back is pressed", () => {
    _renderWizard();
    clickWizardButton("Next");

    clickWizardButton("Back");

    expect(
      screen.getByRole("heading", { name: "About this plugin" }),
    ).toHaveFocus();
  });

  it("offers no Back on the first page", () => {
    _renderWizard();

    expect(
      screen.queryByRole("button", { name: "Back" }),
    ).not.toBeInTheDocument();
  });

  it("installs with the manifest's version, every permission, and no bindings", () => {
    _renderWizard();
    clickWizardButton("Next");

    clickWizardButton("Install");

    expect(mocks.install).toHaveBeenCalledWith({
      workspaceId: "workspace-id",
      pluginId: "avandar.epidemiology",
      installedVersion: "1.2.0",
      grantedPermissions: ["data:context"],
      bindings: [],
    });
  });

  it("refreshes every plugin installs query once installed", () => {
    _renderWizard();

    expect(mocks.installOptions).toMatchObject({
      queriesToInvalidate: [["PluginInstallationClient", "getAll"]],
    });
  });

  it("shows the installed notification and status once the install succeeds", () => {
    _succeedInstall();
    _renderWizard();
    clickWizardButton("Next");

    clickWizardButton("Install");

    expect(mocks.notifySuccess).toHaveBeenCalledWith("Epidemiology installed");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Epidemiology is installed.",
    );
  });

  it("swaps Install and Back for Done once installed, and Done closes the wizard", () => {
    _succeedInstall();
    _renderWizard();
    clickWizardButton("Next");
    clickWizardButton("Install");

    expect(
      screen.queryByRole("button", { name: "Install" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Back" }),
    ).not.toBeInTheDocument();
    clickWizardButton("Done");

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps Install available and reports the error when the install fails", () => {
    mocks.install.mockImplementation(() => {
      mocks.installOptions?.onError(new Error("permission denied"));
    });
    _renderWizard();
    clickWizardButton("Next");

    clickWizardButton("Install");

    expect(mocks.notifyError).toHaveBeenCalledWith({
      title: "Could not install Epidemiology",
      message: "permission denied",
    });
    expect(screen.getByRole("button", { name: "Install" })).toBeEnabled();
  });

  describe("data slots", () => {
    function _renderWizardWithDataSlots(): void {
      _renderWizard(
        makeWizardManifestModule({
          permissions: ["data:slots"],
          dataSlots: WIZARD_DATA_SLOTS,
        }),
      );
    }

    it("gives each data slot its own page, titled and described by the slot", () => {
      _renderWizardWithDataSlots();

      clickWizardButton("Next");

      expect(screen.getByRole("heading", { name: "Cases" })).toHaveFocus();
      expect(
        screen.getByText("The case records the epicurve counts."),
      ).toBeInTheDocument();
      expect(screen.getByText("Records")).toBeInTheDocument();
    });

    it("offers Skip for now on an optional data slot and keeps Next off until it is bound", () => {
      _renderWizardWithDataSlots();
      clickWizardButton("Next");

      expect(
        screen.getByRole("button", { name: "Skip for now" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
      clickWizardButton("Bind Cases");

      expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
    });

    it("blocks Next on a required data slot until it is bound, with no Skip", () => {
      _renderWizardWithDataSlots();
      clickWizardButton("Next");
      clickWizardButton("Skip for now");

      expect(screen.getByRole("heading", { name: "Deaths" })).toHaveFocus();
      expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
      expect(
        screen.queryByRole("button", { name: "Skip for now" }),
      ).not.toBeInTheDocument();
      clickWizardButton("Bind Deaths");

      expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
    });

    it("installs with the bindings chosen and none for a skipped slot", () => {
      _renderWizardWithDataSlots();
      clickWizardButton("Next");
      clickWizardButton("Bind Cases");
      clickWizardButton("Skip for now");
      clickWizardButton("Bind Deaths");
      clickWizardButton("Next");

      clickWizardButton("Install");

      expect(mocks.install).toHaveBeenCalledWith(
        expect.objectContaining({
          grantedPermissions: ["data:slots"],
          bindings: [makeWizardDraft("deaths")],
        }),
      );
    });

    it("lists the records each data slot reads on the Confirm step", () => {
      _renderWizardWithDataSlots();
      clickWizardButton("Next");
      clickWizardButton("Skip for now");
      clickWizardButton("Bind Deaths");

      clickWizardButton("Next");

      expect(screen.getByText("Cases: not chosen yet")).toBeInTheDocument();
      expect(
        screen.getByText("Deaths: Case type: Measles deaths"),
      ).toBeInTheDocument();
    });
  });
});
