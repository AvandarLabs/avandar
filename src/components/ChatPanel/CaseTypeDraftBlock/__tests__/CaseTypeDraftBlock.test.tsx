/**
 * The draft card is the whole point of the Case Manager flow: it must arrive
 * prefilled, and confirming it must persist exactly what the user sees, so
 * these cover the prefill, value shapes, and the resulting insert payload.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import {
  fireEvent,
  makeHasPermissionFromAppRoles,
  render,
  screen,
  waitFor,
  within,
} from "@/test-utils";
import { pickMantineSelectOption } from "@/test-utils/pickMantineSelectOption";
import { CaseTypeDraftBlock } from "../CaseTypeDraftBlock";
import {
  CATALOG_DATASETS,
  CENSUS_DATASET_ID,
  CENSUS_FIPS_COLUMN_ID,
  DEATHS_DATASET_ID,
  FIPS_COLUMN_ID,
  getValueShapeControl,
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

// Creating a case type shows a toast, and every Mantine toast mounted here
// leaves a 4s auto-close timer that unmounting cannot clear. When that timer
// outlives the file it fires after jsdom is torn down and fails the whole run
// with "window is not defined", so no real toast is mounted.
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

describe("CaseTypeDraftBlock", () => {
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

  it("persists a field switched to every value as a list without a value rule", async () => {
    render(<CaseTypeDraftBlock />);

    fireEvent.click(
      within(getValueShapeControl("Population")).getByRole("radio", {
        name: "Every value",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Create case type" }));

    await waitFor(() => {
      expect(applyCreatedCaseTypesMock).toHaveBeenCalled();
    });
    const [call] = applyCreatedCaseTypesMock.mock.calls;
    const population = call?.[0].caseTypes[0].attributes.find(
      (attribute: { name: string }) => {
        return attribute.name === "Population";
      },
    );
    expect(population).toMatchObject({ valueShape: "list" });
    expect(population).not.toHaveProperty("valuePickerRuleType");
  });

  it("hides the value picker of a field that keeps every value", () => {
    render(<CaseTypeDraftBlock />);
    expect(
      screen.queryAllByLabelText("Value to keep for Population"),
    ).not.toHaveLength(0);

    fireEvent.click(
      within(getValueShapeControl("Population")).getByRole("radio", {
        name: "Every value",
      }),
    );

    expect(
      screen.queryAllByLabelText("Value to keep for Population"),
    ).toHaveLength(0);
  });

  it("locks the label and each join key to one value", () => {
    render(<CaseTypeDraftBlock />);

    ["State", "County code", "Census county code"].forEach((fieldName) => {
      expect(
        within(getValueShapeControl(fieldName)).getByRole("radio", {
          name: "Every value",
        }),
      ).toBeDisabled();
    });
  });

  it("says why the label and each join key keep one value", () => {
    render(<CaseTypeDraftBlock />);

    ["State", "County code", "Census county code"].forEach((fieldName) => {
      expect(getValueShapeControl(fieldName)).toHaveAccessibleDescription(
        "Join keys and the label keep one value.",
      );
    });
  });

  it("gives a field that can keep every value no note", () => {
    render(<CaseTypeDraftBlock />);

    expect(
      getValueShapeControl("Population"),
    ).not.toHaveAccessibleDescription();
  });

  it("renders nothing when no draft is pending", () => {
    useChatPanelStateMock.mockReturnValue({
      pendingCaseTypeDraft: undefined,
    });
    render(<CaseTypeDraftBlock />);

    expect(screen.queryByText("Draft case type")).not.toBeInTheDocument();
  });

  it("arrives prefilled with the proposed name and description", () => {
    render(<CaseTypeDraftBlock />);

    expect(screen.getByLabelText("Name")).toHaveValue("County COVID record");
    expect(screen.getByLabelText("Description")).toHaveValue(
      "One county's reported deaths",
    );
  });

  it("shows a section per contributing dataset, not just one", () => {
    render(<CaseTypeDraftBlock />);

    expect(
      screen.getByRole("combobox", { name: "Dataset long-us-deaths.csv" }),
    ).toHaveValue("long-us-deaths.csv");
    expect(
      screen.getByRole("combobox", { name: "Dataset county-census.csv" }),
    ).toHaveValue("county-census.csv");
    expect(screen.getByText("2 datasets joined")).toBeInTheDocument();
  });

  it("shows each dataset's own join key", () => {
    render(<CaseTypeDraftBlock />);

    const joinKeys = screen.getAllByLabelText("Join key").filter((element) => {
      return element.tagName === "INPUT";
    });
    expect(joinKeys).toHaveLength(2);
    expect(joinKeys[0]).toHaveValue("fips");
    expect(joinKeys[1]).toHaveValue("county_fips");
  });

  it("preselects the included attributes and leaves marginal ones unchecked", () => {
    render(<CaseTypeDraftBlock />);

    expect(screen.getByLabelText("Include State")).toBeChecked();
    expect(screen.getByLabelText("Include Population")).toBeChecked();
    expect(screen.getByLabelText("Include Total deaths")).not.toBeChecked();
    expect(screen.getByLabelText("Review notes")).not.toBeChecked();
  });

  it("keeps every join key locked so each dataset stays matchable", () => {
    render(<CaseTypeDraftBlock />);

    expect(screen.getByLabelText("Include County code")).toBeDisabled();
    expect(screen.getByLabelText("Include Census county code")).toBeDisabled();
  });

  it("persists columns from both datasets with a join key for each", async () => {
    render(<CaseTypeDraftBlock />);

    fireEvent.click(screen.getByRole("button", { name: "Create case type" }));

    await waitFor(() => {
      expect(applyCreatedCaseTypesMock).toHaveBeenCalled();
    });
    const [call] = applyCreatedCaseTypesMock.mock.calls;
    const caseType = call?.[0].caseTypes[0];

    expect(caseType.identities).toEqual([
      { datasetId: DEATHS_DATASET_ID, primaryKeyColumnId: FIPS_COLUMN_ID },
      {
        datasetId: CENSUS_DATASET_ID,
        primaryKeyColumnId: CENSUS_FIPS_COLUMN_ID,
      },
    ]);
    expect(
      caseType.attributes.map((attribute: { name: string }) => {
        return attribute.name;
      }),
    ).toEqual(["County code", "State", "Census county code", "Population"]);
    expect(removeCreatedCaseTypeDraftMock).toHaveBeenCalledWith({
      chat: undefined,
      draft: makeDraft(),
    });
  });

  it("persists a column the user checked on before confirming", async () => {
    render(<CaseTypeDraftBlock />);

    fireEvent.click(screen.getByLabelText("Include Total deaths"));
    fireEvent.click(screen.getByRole("button", { name: "Create case type" }));

    await waitFor(() => {
      expect(applyCreatedCaseTypesMock).toHaveBeenCalled();
    });
    const [call] = applyCreatedCaseTypesMock.mock.calls;
    const attributeNames = call?.[0].caseTypes[0].attributes.map(
      (attribute: { name: string }) => {
        return attribute.name;
      },
    );
    expect(attributeNames).toContain("Total deaths");
  });

  it("drops a removed dataset and its columns from what is persisted", async () => {
    render(<CaseTypeDraftBlock />);

    fireEvent.click(
      screen.getByRole("button", { name: "Remove county-census.csv" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Create case type" }));

    await waitFor(() => {
      expect(applyCreatedCaseTypesMock).toHaveBeenCalled();
    });
    const [call] = applyCreatedCaseTypesMock.mock.calls;
    const caseType = call?.[0].caseTypes[0];

    expect(caseType.identities).toEqual([
      { datasetId: DEATHS_DATASET_ID, primaryKeyColumnId: FIPS_COLUMN_ID },
    ]);
    expect(
      caseType.attributes.map((attribute: { name: string }) => {
        return attribute.name;
      }),
    ).toEqual(["County code", "State"]);
  });

  it("removes the only dataset and then lets the user choose another", () => {
    useChatPanelStateMock.mockReturnValue({
      pendingCaseTypeDraft: {
        ...makeDraft(),
        sourceDatasets: [
          { datasetId: DEATHS_DATASET_ID, primaryKeyColumnId: FIPS_COLUMN_ID },
        ],
        attributes: makeDraft().attributes.filter((attribute) => {
          return attribute.datasetId === DEATHS_DATASET_ID;
        }),
      },
    });
    render(<CaseTypeDraftBlock />);

    fireEvent.click(
      screen.getByRole("button", { name: "Remove long-us-deaths.csv" }),
    );

    expect(screen.getByText("No datasets")).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Dataset" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create case type" }),
    ).toBeDisabled();

    pickMantineSelectOption("Dataset", "hospitals.csv");
    expect(
      screen.getByRole("combobox", { name: "Dataset hospitals.csv" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create case type" }),
    ).toBeDisabled();

    pickMantineSelectOption("Add a field from hospitals.csv", "beds");
    expect(
      screen.getByRole("button", { name: "Create case type" }),
    ).toBeEnabled();
  });
});
