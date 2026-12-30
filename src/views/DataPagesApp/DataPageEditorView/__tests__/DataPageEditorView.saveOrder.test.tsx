import { useRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import { DataPageEditorTestFixtures } from "./DataPageEditorTestFixtures";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactElement } from "react";

vi.mock("@/hooks/permissions/useUserAppRoles/useUserAppRoles", () => {
  return {
    useUserAppRoles: () => {
      return [
        {
          data_pages: "viewer",
          data_sources: "viewer",
          data_explorer: "viewer",
          settings: "viewer",
        },
        false,
      ] as const;
    },
  };
});

const { DataPageEditorView } =
  await import("@/views/DataPagesApp/DataPageEditorView/DataPageEditorView");

vi.mock("@puckeditor/core/puck.css", () => {
  return {};
});

vi.mock("@puckeditor/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@puckeditor/core")>();
  const { PuckMock } = await import("./PuckMock");
  const { createUsePuckMock } = await import("./PuckMock.helpers");
  return { ...actual, Puck: PuckMock, createUsePuck: createUsePuckMock };
});

vi.mock("@/components/layouts/AppSlate/AppSlate", () => {
  return {
    AppSlate: ({ children }: { children: ReactElement }): ReactElement => {
      return children;
    },
  };
});

// A probe rather than a null stub: the toolbar's only remaining job around
// publishing is handing the unsaved-changes flag to the share button, which
// forwards it to the modal's publish gate. Rendering it as an attribute lets
// the dirty-state tests below assert that hand-off without mounting the modal.
vi.mock(
  "@/views/DataPagesApp/DataPageShareModal/DataPageShareButton",
  async () => {
    const { createElement } = await import("react");
    return {
      DataPageShareButton: ({
        hasUnsavedChanges,
        dataPage,
      }: {
        hasUnsavedChanges: boolean;
        dataPage: DataPage.T;
      }): ReactElement => {
        return createElement("div", {
          "data-testid": "data-page-share-button",
          "data-has-unsaved-changes": String(hasUnsavedChanges),
          "data-data-page-id": dataPage.id,
          "data-config": JSON.stringify(dataPage.config),
        });
      },
    };
  },
);

vi.mock(
  "@/views/DataPagesApp/DataPageEditorView/useDataPagePuckConfig/useDataPagePuckConfig",
  () => {
    return {
      useDataPagePuckConfig: (): Record<string, unknown> => {
        return {};
      },
      getDataPageTitleFromPuckData: (): string => {
        return "Test Dashboard";
      },
    };
  },
);

vi.mock(
  "@/views/DataPagesApp/AvaPage/utils/getAvaPageMetadataFromDataPage/getAvaPageMetadataFromDataPage",
  () => {
    return {
      getAvaPageMetadataFromDataPage: (): Record<string, unknown> => {
        return {};
      },
    };
  },
);

vi.mock("@/views/DataPagesApp/AvaPage/utils/upgradeAvaPageData", () => {
  return {
    upgradeAvaPageData: <T,>(data: T): T => {
      return data;
    },
  };
});

vi.mock(
  "@/views/DataPagesApp/AvaPage/migrations/getVersionFromAvaPageData",
  () => {
    return {
      getVersionFromAvaPageData: (): number => {
        return 1;
      },
    };
  },
);

const getById = vi.hoisted(() => {
  return vi.fn();
});

type UpdateVariables = {
  id: DataPage.Id;
  data: { name: string; config: DataPage.T["config"] };
};

const control = vi.hoisted(() => {
  return {
    sent: [] as number[],
    preparations: [] as Array<() => void>,
    mutations: [] as Array<{ resolve: () => void; reject: () => void }>,
    deferPreparation: false,
    deferMutation: false,
  };
});

vi.mock(
  "@/views/DataPagesApp/AvaPage/utils/DataPageColumnBindingPreparation/DataPageColumnBindingPreparation",
  () => {
    return {
      DataPageColumnBindingPreparation: {
        prepareDocument: ({ data }: { data: unknown }) => {
          if (control.deferPreparation) {
            control.deferPreparation = false;
            return new Promise((resolve) => {
              control.preparations.push(() => {
                return resolve(data);
              });
            });
          }
          return Promise.resolve(data);
        },
      },
    };
  },
);

beforeEach(() => {
  control.sent = [];
  control.preparations = [];
  control.mutations = [];
  control.deferPreparation = false;
  control.deferMutation = false;
  getById.mockReset();
});

function _getSavedContentLength(variables: UpdateVariables): number {
  const updateConfig = variables.data.config;
  if (
    updateConfig &&
    typeof updateConfig === "object" &&
    "content" in updateConfig &&
    Array.isArray(updateConfig.content)
  ) {
    return updateConfig.content.length;
  }
  return 0;
}

function useMockDataPageUpdate(config: {
  onSuccess?: (dataPage: DataPage.T, variables: UpdateVariables) => void;
}) {
  const latestConfig = useRef(config);
  latestConfig.current = config;
  const save = async (variables: UpdateVariables) => {
    control.sent.push(_getSavedContentLength(variables));
    if (control.deferMutation) {
      await new Promise<void>((resolve, reject) => {
        control.mutations.push({
          resolve,
          reject: () => {
            return reject(new Error("network failed"));
          },
        });
      });
    }
    latestConfig.current.onSuccess?.(
      {
        ...DataPageEditorTestFixtures._makeDataPage(),
        id: variables.id,
        ...variables.data,
      },
      variables,
    );
  };
  return [Object.assign(save, { async: save }), false];
}

vi.mock("@/clients/dataPages/DataPageClient/DataPageClient", () => {
  return {
    DataPageClient: {
      getById,
      useUpdate: (config: {
        onSuccess?: (
          dataPage: DataPage.T,
          variables: UpdateVariables,
        ) => void;
      }) => {
        return useMockDataPageUpdate(config);
      },
      useFullDelete: () => {
        return [vi.fn(), false];
      },
      QueryKeys: {
        getAll: () => {
          return ["data_pages"];
        },
        getById: () => {
          return ["data_pages", "id"];
        },
      },
    },
  };
});

const { renderWithProviders, _makeDataPage } = DataPageEditorTestFixtures;

function savedConfig() {
  return JSON.parse(
    screen.getByTestId("data-page-share-button").getAttribute("data-config") ??
      "{}",
  );
}

function _share() {
  return screen.getByTestId("data-page-share-button");
}

function _save() {
  fireEvent.click(screen.getByRole("button", { name: /save/i }));
}

function _add() {
  fireEvent.click(screen.getByTestId("puck-add-component"));
}

describe("dashboard save ordering", () => {
  it("sends only the newest completed preparation", async () => {
    control.deferPreparation = true;
    renderWithProviders(
      <DataPageEditorView dataPage={_makeDataPage()} workspaceSlug="test" />,
    );
    _add();
    _save();
    await waitFor(() => {
      return expect(control.preparations).toHaveLength(1);
    });
    _add();
    _save();
    await waitFor(() => {
      return expect(control.sent).toEqual([2]);
    });
    await act(async () => {
      return control.preparations[0]?.();
    });
    expect(control.sent).toEqual([2]);
    expect(savedConfig().content).toHaveLength(2);
    expect(_share()).toHaveAttribute("data-has-unsaved-changes", "false");
  });

  it.each([false, true])(
    "serializes saves and retains the last successful snapshot (second fails: %s)",
    async (failSecond) => {
      control.deferMutation = true;
      renderWithProviders(
        <DataPageEditorView
          dataPage={_makeDataPage()}
          workspaceSlug="test"
        />,
      );
      _add();
      _save();
      await waitFor(() => {
        return expect(control.sent).toEqual([1]);
      });
      _add();
      _save();
      await act(async () => {
        await Promise.resolve();
      });
      expect(control.sent).toEqual([1]);
      await act(async () => {
        return control.mutations[0]?.resolve();
      });
      await waitFor(() => {
        return expect(control.sent).toEqual([1, 2]);
      });
      expect(savedConfig().content).toHaveLength(1);
      expect(_share()).toHaveAttribute("data-has-unsaved-changes", "true");
      await act(async () => {
        return failSecond
          ? control.mutations[1]?.reject()
          : control.mutations[1]?.resolve();
      });
      if (failSecond) {
        expect(savedConfig().content).toHaveLength(1);
        expect(_share()).toHaveAttribute("data-has-unsaved-changes", "true");
        _save();
        await waitFor(() => {
          return expect(control.sent).toEqual([1, 2, 2]);
        });
        await act(async () => {
          return control.mutations[2]?.resolve();
        });
      }
      await waitFor(() => {
        return expect(_share()).toHaveAttribute(
          "data-has-unsaved-changes",
          "false",
        );
      });
      expect(savedConfig().content).toHaveLength(2);
    },
  );
});
