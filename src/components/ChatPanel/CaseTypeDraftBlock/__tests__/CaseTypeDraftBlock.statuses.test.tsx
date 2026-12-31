/**
 * Covers permissions, discard/failure paths, proposed statuses, and reserved
 * status field validation on the CaseTypeDraftBlock card.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import {
  fireEvent,
  makeHasPermissionFromAppRoles,
  render,
  screen,
  waitFor,
} from "@/test-utils";
import { CaseTypeDraftBlock } from "../CaseTypeDraftBlock";
import {
  CATALOG_DATASETS,
  makeDraft,
  WORKSPACE_ID,
} from "./CaseTypeDraftBlock.fixtures";
import type { PermissionKey } from "$/models/Permissions/Permissions";

const {
  applyCreatedCaseTypesMock,
  hasPermissionMock,
  removeCreatedCaseTypeDraftMock,
  setPendingCaseTypeDraftMock,
  useChatPanelStateMock,
} = vi.hoisted(() => {
  return {
    applyCreatedCaseTypesMock: vi.fn().mockResolvedValue(undefined),
    hasPermissionMock: vi.fn<(permissionKey: PermissionKey) => boolean>(),
    removeCreatedCaseTypeDraftMock: vi.fn(),
    setPendingCaseTypeDraftMock: vi.fn(),
    useChatPanelStateMock: vi.fn(),
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace");

vi.mock("@/hooks/permissions/useHasPermission/useHasPermission", () => {
  return { useHasPermission: hasPermissionMock };
});

vi.mock(
  "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager",
  () => {
    return {
      ChatPanelStateManager: {
        useState: useChatPanelStateMock,
        useDispatch: () => {
          return {
            setPendingCaseTypeDraft: setPendingCaseTypeDraftMock,
            removeCreatedCaseTypeDraft: removeCreatedCaseTypeDraftMock,
          };
        },
      },
    };
  },
);

vi.mock(
  "@/views/OntologyDesignerApp/applyCreatedCaseTypes/applyCreatedCaseTypes",
  () => {
    return { applyCreatedCaseTypes: applyCreatedCaseTypesMock };
  },
);

vi.mock("@/utils/notifications/notify", () => {
  return {
    notifyError: vi.fn(),
    notifySuccess: vi.fn(),
    notifyWarning: vi.fn(),
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      useGetAll: () => {
        const columns = CATALOG_DATASETS.flatMap((dataset) => {
          return dataset.columns;
        });
        return [columns];
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetAll: () => {
        return [
          CATALOG_DATASETS.map((dataset) => {
            return { id: dataset.id, name: dataset.name };
          }),
        ];
      },
      useGetAllDatasetsWithColumns: () => {
        return [CATALOG_DATASETS];
      },
    },
  };
});

describe("CaseTypeDraftBlock statuses and permissions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    applyCreatedCaseTypesMock.mockResolvedValue(undefined);
    hasPermissionMock.mockImplementation(
      makeHasPermissionFromAppRoles({ case_types: "editor" }),
    );
    vi.mocked(useCurrentWorkspace).mockReturnValue({
      id: WORKSPACE_ID,
    } as ReturnType<typeof useCurrentWorkspace>);
    useChatPanelStateMock.mockReturnValue({
      pendingCaseTypeDraft: makeDraft(),
    });
  });

  it("keeps the draft open when the insert fails", async () => {
    applyCreatedCaseTypesMock.mockRejectedValue(new Error("insert failed"));
    render(<CaseTypeDraftBlock />);

    fireEvent.click(screen.getByRole("button", { name: "Create case type" }));

    await waitFor(() => {
      expect(applyCreatedCaseTypesMock).toHaveBeenCalled();
    });
    expect(removeCreatedCaseTypeDraftMock).not.toHaveBeenCalled();
  });

  it("clears the draft when the user discards it", () => {
    render(<CaseTypeDraftBlock />);

    fireEvent.click(screen.getByRole("button", { name: "Discard" }));

    expect(setPendingCaseTypeDraftMock).toHaveBeenCalledWith(undefined);
    expect(applyCreatedCaseTypesMock).not.toHaveBeenCalled();
  });

  it("hides Create case type from a case_types viewer", () => {
    hasPermissionMock.mockImplementation(
      makeHasPermissionFromAppRoles({ case_types: "viewer" }),
    );
    render(<CaseTypeDraftBlock />);

    expect(
      screen.queryByRole("button", { name: "Create case type" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Discard" })).toBeInTheDocument();
  });

  it("lists the proposed statuses with what each one means", () => {
    useChatPanelStateMock.mockReturnValue({
      pendingCaseTypeDraft: {
        ...makeDraft(),
        statuses: [
          {
            name: "Suspected",
            description: "Reported but not yet tested.",
            color: "#fab005",
          },
          {
            name: "Confirmed",
            description: "A lab test came back positive.",
            color: "#fa5252",
          },
        ],
        defaultStatusName: "Suspected",
      },
    });
    render(<CaseTypeDraftBlock />);

    const list = screen.getByRole("list", { name: "Proposed statuses" });
    expect(list).toHaveTextContent("Suspected");
    expect(list).toHaveTextContent("A lab test came back positive.");
  });

  it("lists the default statuses when the proposal has none", () => {
    render(<CaseTypeDraftBlock />);

    const list = screen.getByRole("list", { name: "Proposed statuses" });
    expect(list).toHaveTextContent("Active");
    expect(list).toHaveTextContent("Inactive");
  });

  it("swaps the list for the status editor on Edit statuses", () => {
    render(<CaseTypeDraftBlock />);

    fireEvent.click(screen.getByRole("button", { name: "Edit statuses" }));

    expect(
      screen.queryByRole("list", { name: "Proposed statuses" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("radiogroup", { name: "Default status" }),
    ).toBeInTheDocument();
  });

  it("persists the proposed statuses and default when created", async () => {
    useChatPanelStateMock.mockReturnValue({
      pendingCaseTypeDraft: {
        ...makeDraft(),
        statuses: [
          { name: "Suspected", description: "", color: "#fab005" },
          { name: "Confirmed", description: "", color: "#fa5252" },
        ],
        defaultStatusName: "Confirmed",
      },
    });
    render(<CaseTypeDraftBlock />);

    fireEvent.click(screen.getByRole("button", { name: "Create case type" }));

    await waitFor(() => {
      expect(applyCreatedCaseTypesMock).toHaveBeenCalled();
    });
    const caseType = applyCreatedCaseTypesMock.mock.calls[0]?.[0].caseTypes[0];
    expect(
      caseType.statuses.map((status: { name: string }) => {
        return status.name;
      }),
    ).toEqual(["Suspected", "Confirmed"]);
    expect(caseType.defaultStatusName).toBe("Confirmed");
  });

  it("flags an attribute renamed to status and blocks creation", () => {
    render(<CaseTypeDraftBlock />);

    fireEvent.change(screen.getByLabelText("Name for state"), {
      target: { value: "Status" },
    });

    expect(
      screen.getByText(
        "Every case type already has a status. Choose another name.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create case type" }),
    ).toBeDisabled();
  });

  it("flags a hand-filled field named status and offers no add", () => {
    render(<CaseTypeDraftBlock />);

    fireEvent.change(screen.getByLabelText("Add a field filled in by hand"), {
      target: { value: "status" },
    });

    expect(
      screen.getByText(
        "Every case type already has a status. Choose another name.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add field" })).toBeDisabled();
  });
});
