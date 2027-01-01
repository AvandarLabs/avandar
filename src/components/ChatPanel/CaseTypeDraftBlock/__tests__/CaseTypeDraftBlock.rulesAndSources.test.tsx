/**
 * Covers value-picker rules, per-period date columns, and adding or replacing
 * source datasets and columns on CaseTypeDraftBlock.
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
import {
  getMantineSelectDropdown,
  pickMantineSelectOption,
} from "@/test-utils/pickMantineSelectOption";
import { CaseTypeDraftBlock } from "../CaseTypeDraftBlock";
import {
  BEDS_COLUMN_ID,
  CATALOG_DATASETS,
  getRuleInput,
  getValueShapeControl,
  HOSPITAL_DATASET_ID,
  makeDraft,
  offeredRules,
  REPORT_DATE_COLUMN_ID,
  STATE_COLUMN_ID,
  UNLISTED_COLUMN_ID,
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

describe("CaseTypeDraftBlock value rules and sources", () => {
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

  // Creation saves `most_frequent` for every join key, so the row shows that
  // rule rather than the one chat proposed ("first" in this draft).
  it("shows each join key keeping its value as is, whatever rule chat proposed", () => {
    render(<CaseTypeDraftBlock />);

    ["County code", "Census county code"].forEach((fieldName) => {
      const ruleInput = getRuleInput(fieldName);
      expect(ruleInput).toHaveValue("Most frequent");
      expect(ruleInput).toBeDisabled();
      expect(ruleInput).toHaveAccessibleDescription(
        "ID fields keep their value as is.",
      );
    });
  });

  it("leaves the value to keep editable on a field that is not a join key", () => {
    render(<CaseTypeDraftBlock />);

    const ruleInput = getRuleInput("Population");
    expect(ruleInput).toBeEnabled();
    expect(ruleInput).toHaveValue("Max");
  });

  it("moves the lock to the new join key when the user changes it", () => {
    render(<CaseTypeDraftBlock />);

    const deathsJoinKey = screen.getAllByRole("combobox", {
      name: "Join key",
    })[0]!;
    const dropdown = document.querySelectorAll<HTMLElement>(
      ".mantine-Select-dropdown",
    )[screen.getAllByRole("combobox").indexOf(deathsJoinKey)]!;
    fireEvent.click(deathsJoinKey);
    fireEvent.click(
      within(dropdown).getByRole("option", { name: "state", hidden: true }),
    );

    expect(getRuleInput("State")).toBeDisabled();
    expect(getRuleInput("State")).toHaveValue("Most frequent");
    expect(getRuleInput("County code")).toBeEnabled();
    expect(getRuleInput("County code")).toHaveValue("First");
    expect(getRuleInput("County code")).not.toHaveAccessibleDescription();
    expect(getRuleInput("Census county code")).toBeDisabled();
  });

  it("offers neither sum nor average for a text column", () => {
    render(<CaseTypeDraftBlock />);

    expect(offeredRules("Value to keep for State")).toEqual([
      "Most frequent",
      "First",
      "Count",
      "Alphabetically last",
      "Alphabetically first",
    ]);
  });

  it("names max and min alphabetically for a text column", () => {
    render(<CaseTypeDraftBlock />);

    const rules = offeredRules("Value to keep for State");
    expect(rules).toContain("Alphabetically last");
    expect(rules).toContain("Alphabetically first");
    expect(rules).not.toContain("Max");
    expect(rules).not.toContain("Min");
  });

  it("offers every rule for a whole-number column", () => {
    render(<CaseTypeDraftBlock />);

    expect(offeredRules("Value to keep for Total deaths")).toEqual([
      "Most frequent",
      "First",
      "Sum",
      "Average",
      "Count",
      "Max",
      "Min",
    ]);
  });

  it("shows the rule that will be saved when the proposed one does not fit the column", () => {
    useChatPanelStateMock.mockReturnValue({
      pendingCaseTypeDraft: {
        ...makeDraft(),
        attributes: makeDraft().attributes.map((attribute) => {
          return attribute.columnId === STATE_COLUMN_ID
            ? { ...attribute, valuePickerRuleType: "sum" as const }
            : attribute;
        }),
      },
    });
    render(<CaseTypeDraftBlock />);

    expect(
      screen.getByRole("combobox", { name: "Value to keep for State" }),
    ).toHaveValue("Most frequent");
  });

  it("offers every rule while a column's type is unknown", () => {
    useChatPanelStateMock.mockReturnValue({
      pendingCaseTypeDraft: {
        ...makeDraft(),
        attributes: makeDraft().attributes.map((attribute) => {
          return attribute.columnId === STATE_COLUMN_ID
            ? { ...attribute, columnId: UNLISTED_COLUMN_ID }
            : attribute;
        }),
      },
    });
    render(<CaseTypeDraftBlock />);

    expect(offeredRules("Value to keep for State")).toEqual([
      "Most frequent",
      "First",
      "Sum",
      "Average",
      "Count",
      "Max",
      "Min",
    ]);
  });

  it("creates a per-month field with its dataset's first date column", async () => {
    render(<CaseTypeDraftBlock />);

    fireEvent.click(screen.getByLabelText("Include Total deaths"));
    fireEvent.click(
      within(getValueShapeControl("Total deaths")).getByRole("radio", {
        name: "Per period",
      }),
    );
    const dateColumnInput = screen
      .getAllByLabelText("Date column for Total deaths")
      .find((element) => {
        return element.tagName === "INPUT";
      });
    expect(dateColumnInput).toHaveValue("report_date");
    fireEvent.click(screen.getByRole("button", { name: "Create case type" }));

    await waitFor(() => {
      expect(applyCreatedCaseTypesMock).toHaveBeenCalled();
    });
    const [call] = applyCreatedCaseTypesMock.mock.calls;
    const totalDeaths = call?.[0].caseTypes[0].attributes.find(
      (attribute: { name: string }) => {
        return attribute.name === "Total deaths";
      },
    );
    expect(totalDeaths).toMatchObject({
      valueShape: "bucketed_list",
      valuePickerRuleType: "sum",
      bucketGrain: "month",
      bucketColumnId: REPORT_DATE_COLUMN_ID,
    });
  });

  it("does not offer a dataset another section already uses", () => {
    render(<CaseTypeDraftBlock />);

    const optionLabels = within(
      getMantineSelectDropdown("Dataset long-us-deaths.csv"),
    )
      .getAllByRole("option", { hidden: true })
      .map((option) => {
        return option.textContent;
      });

    expect(optionLabels).toEqual(["long-us-deaths.csv", "hospitals.csv"]);
  });

  it("changes a drafted dataset and drops the fields that came from it", () => {
    render(<CaseTypeDraftBlock />);

    pickMantineSelectOption("Dataset long-us-deaths.csv", "hospitals.csv");

    expect(
      screen.queryByLabelText("Include County code"),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Include State")).not.toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Dataset hospitals.csv" }),
    ).toBeInTheDocument();
    expect(screen.getByText("2 datasets joined")).toBeInTheDocument();
  });

  it("persists a joined dataset and column the draft did not include", async () => {
    render(<CaseTypeDraftBlock />);

    pickMantineSelectOption("Add a dataset", "hospitals.csv");
    pickMantineSelectOption("Add a field from hospitals.csv", "beds");
    fireEvent.click(screen.getByRole("button", { name: "Create case type" }));

    await waitFor(() => {
      expect(applyCreatedCaseTypesMock).toHaveBeenCalled();
    });
    const [call] = applyCreatedCaseTypesMock.mock.calls;
    const caseType = call?.[0].caseTypes[0];
    expect(caseType.identities).toContainEqual({
      datasetId: HOSPITAL_DATASET_ID,
      primaryKeyColumnId: BEDS_COLUMN_ID,
    });
    expect(
      caseType.attributes.map((attribute: { name: string }) => {
        return attribute.name;
      }),
    ).toContain("beds");
  });

  it("persists a column added to a dataset the draft already uses", async () => {
    render(<CaseTypeDraftBlock />);

    pickMantineSelectOption(
      "Add a field from long-us-deaths.csv",
      "confirmed_cases",
    );
    fireEvent.click(screen.getByRole("button", { name: "Create case type" }));

    await waitFor(() => {
      expect(applyCreatedCaseTypesMock).toHaveBeenCalled();
    });
    const [call] = applyCreatedCaseTypesMock.mock.calls;
    const names = call?.[0].caseTypes[0].attributes.map(
      (attribute: { name: string }) => {
        return attribute.name;
      },
    );
    expect(names).toContain("confirmed_cases");
  });
});
