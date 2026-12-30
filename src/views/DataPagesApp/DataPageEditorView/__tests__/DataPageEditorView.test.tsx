import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import { DataPageEditorTestFixtures } from "./DataPageEditorTestFixtures";
import { EditorRevisionProbe } from "./EditorRevisionProbe";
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

const invalidateRouter = vi.hoisted(() => {
  return vi.fn().mockResolvedValue(undefined);
});

const saveControl = vi.hoisted(() => {
  return {
    deferred: false,
    completions: [] as Array<() => void>,
  };
});

const { saveDataPage } = vi.hoisted<{
  saveDataPage: ReturnType<typeof vi.fn>;
}>(() => {
  return { saveDataPage: vi.fn() };
});
beforeEach(() => {
  saveDataPage.mockClear();
  saveControl.deferred = false;
  saveControl.completions = [];
  invalidateRouter.mockReset().mockResolvedValue(undefined);
});

vi.mock("@/clients/dataPages/DataPageClient/DataPageClient", () => {
  type Vars = {
    id: DataPage.Id;
    data: { name: string; config: DataPage.T["config"] };
  };
  return {
    DataPageClient: {
      useUpdate: (config: {
        onSuccess?: (dataPage: DataPage.T, variables: Vars) => void;
      }): [(...args: unknown[]) => void, boolean] => {
        const saveFn = (...args: unknown[]) => {
          saveDataPage(...args);
          const variables = args[0] as Vars;
          const complete = () => {
            const base = DataPageEditorTestFixtures._makeDataPage();
            return config.onSuccess?.(
              { ...base, ...variables.data },
              variables,
            );
          };
          if (saveControl.deferred) {
            saveControl.completions.push(complete);
          } else {
            complete();
          }
        };
        return [saveFn, false];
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

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useRouter: () => {
      return { invalidate: invalidateRouter };
    },
    useNavigate: (): ReturnType<typeof vi.fn> => {
      return vi.fn();
    },
  };
});

const { renderWithProviders, _makeDataPage } = DataPageEditorTestFixtures;

function getShareConfigContent(): unknown[] {
  return JSON.parse(
    screen.getByTestId("data-page-share-button").getAttribute("data-config") ??
      "{}",
  ).content;
}

function expectUnsavedChanges(expected: "true" | "false"): void {
  expect(screen.getByTestId("data-page-share-button")).toHaveAttribute(
    "data-has-unsaved-changes",
    expected,
  );
}
function renderEditor(
  options: { dataPage?: DataPage.T; workspaceSlug?: string } = {},
) {
  return renderWithProviders(
    <DataPageEditorView
      dataPage={options.dataPage ?? _makeDataPage()}
      workspaceSlug={options.workspaceSlug ?? "test"}
    />,
  );
}
function addComponent(): void {
  fireEvent.click(screen.getByTestId("puck-add-component"));
}
function clickSave(): void {
  fireEvent.click(screen.getByRole("button", { name: /save/i }));
}
describe("DataPageEditorView", () => {
  it("reports unsaved changes to the share button after a component is added", () => {
    renderEditor({ workspaceSlug: "test-workspace" });
    expect(screen.getByTestId("puck-content-count")).toHaveTextContent("0");
    expectUnsavedChanges("false");
    addComponent();
    expect(screen.getByTestId("puck-content-count")).toHaveTextContent("1");
    expectUnsavedChanges("true");
  });
  it("clears the unsaved-changes flag after saving the new component", async () => {
    renderEditor({ workspaceSlug: "test-workspace" });
    addComponent();
    expectUnsavedChanges("true");
    clickSave();
    await waitFor(() => {
      return expectUnsavedChanges("false");
    });
  });
  it("passes the saved configuration to sharing without remounting the editor", async () => {
    const dataPage = _makeDataPage();
    renderWithProviders(
      <>
        <EditorRevisionProbe />
        <DataPageEditorView dataPage={dataPage} workspaceSlug="test" />
      </>,
    );
    const revision = screen.getByTestId("editor-revision").textContent;
    addComponent();
    clickSave();
    await waitFor(() => {
      return expectUnsavedChanges("false");
    });
    expect(getShareConfigContent()).toHaveLength(1);
    expect(screen.getByTestId("editor-revision")).toHaveTextContent(
      revision ?? "",
    );
    expect(invalidateRouter).not.toHaveBeenCalled();
  });
  it("keeps newer edits unsaved while handing off the persisted configuration", async () => {
    saveControl.deferred = true;
    renderEditor();
    addComponent();
    clickSave();
    await waitFor(() => {
      return expect(saveControl.completions).toHaveLength(1);
    });
    addComponent();
    act(() => {
      return saveControl.completions[0]?.();
    });
    expectUnsavedChanges("true");
    expect(getShareConfigContent()).toHaveLength(1);
  });
  it("keeps the newest saved configuration when responses finish out of order", async () => {
    saveControl.deferred = true;
    renderEditor();
    addComponent();
    clickSave();
    await waitFor(() => {
      return expect(saveControl.completions).toHaveLength(1);
    });
    addComponent();
    clickSave();
    await waitFor(() => {
      return expect(saveControl.completions).toHaveLength(2);
    });
    act(() => {
      return saveControl.completions[1]?.();
    });
    expectUnsavedChanges("false");
    act(() => {
      return saveControl.completions[0]?.();
    });
    expect(getShareConfigContent()).toHaveLength(2);
  });

  it("uses a newer route dashboard after saving", async () => {
    const dataPage = _makeDataPage();
    const view = renderEditor({ dataPage });
    addComponent();
    clickSave();
    await waitFor(() => {
      return expectUnsavedChanges("false");
    });
    view.rerender(
      <DataPageEditorView
        dataPage={{
          ...dataPage,
          config: {
            ...(dataPage.config as Record<string, unknown>),
            content: [],
          } as DataPage.T["config"],
        }}
        workspaceSlug="test"
      />,
    );
    expect(getShareConfigContent()).toHaveLength(0);
  });

  it("saves the dashboard when mod+S is pressed", async () => {
    renderEditor({ workspaceSlug: "test-workspace" });
    addComponent();
    expectUnsavedChanges("true");
    fireEvent.keyDown(document.documentElement, {
      key: "s",
      code: "KeyS",
      metaKey: true,
    });
    await waitFor(() => {
      return expectUnsavedChanges("false");
    });
  });
});

describe("DataPageEditorView Puck remount", () => {
  it("does not remount Puck when the dashboard record is a new object with the same id", () => {
    const dataPage = _makeDataPage();
    const { rerender } = renderWithProviders(
      <>
        <EditorRevisionProbe />
        <DataPageEditorView
          dataPage={dataPage}
          workspaceSlug="test-workspace"
        />
      </>,
    );
    const revisionAfterMount =
      screen.getByTestId("editor-revision").textContent;
    rerender(
      <>
        <EditorRevisionProbe />
        <DataPageEditorView
          dataPage={{ ...dataPage }}
          workspaceSlug="test-workspace"
        />
      </>,
    );
    expect(screen.getByTestId("editor-revision")).toHaveTextContent(
      revisionAfterMount ?? "",
    );
  });
});

it("loading the same legacy chart twice neither saves nor changes its stored names", () => {
  const dataPage = _makeDataPage();
  dataPage.config = {
    root: { props: { title: "Legacy", schemaVersion: 4 } },
    content: [
      {
        type: "DataViz",
        props: {
          id: "chart",
          nlQuery: {
            prompt: "Sales",
            rawSql: "SELECT revenue FROM sales",
            generations: [],
          },
          vizType: "line",
          vizConfig: {
            vizType: "line",
            xAxisKey: "region",
            series: [{ key: "revenue", renderAs: "line", color: "#123456" }],
            withLegend: true,
          },
          localFilters: [],
          globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
        },
      },
    ],
  } as DataPage.T["config"];
  const original = JSON.stringify(dataPage.config);
  renderEditor({ dataPage }).unmount();
  renderEditor({ dataPage }).unmount();
  expect(saveDataPage).not.toHaveBeenCalled();
  expect(JSON.stringify(dataPage.config)).toBe(original);
});
