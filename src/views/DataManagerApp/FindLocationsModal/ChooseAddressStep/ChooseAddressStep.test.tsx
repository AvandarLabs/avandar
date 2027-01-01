import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@/test-utils";
import {
  getMantineSelectDropdown,
  pickMantineSelectOption,
} from "@/test-utils/pickMantineSelectOption";
import {
  LATITUDE_COLUMN,
  LOCATION_MATCH_COLUMN,
  LONGITUDE_COLUMN,
  makeSavedSettings,
  STREET_COLUMN,
  TEST_COLUMNS,
  TEST_DRAFT,
  TEST_WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  createTestContextValue,
  renderInFindLocationsContext,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.fixtures";
import {
  resetFindLocationsTestState,
  TEST_QUERY_CLIENT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import {
  collectFromTestRows,
  createFakeServices,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import { ChooseAddressStep } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/ChooseAddressStep";
import type {
  AddressSettingsDraft,
  FindLocationsServices,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { FindLocationsContextValue } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";

function ChooseAddressHarness(props: {
  initialDraft: AddressSettingsDraft;
  onNext: () => void;
}): JSX.Element {
  const [draft, setDraft] = useState(props.initialDraft);
  return (
    <ChooseAddressStep
      draft={draft}
      onDraftChange={setDraft}
      onNext={props.onNext}
    />
  );
}

function _renderStep({
  initialDraft,
  contextValue = createTestContextValue(),
}: {
  initialDraft: AddressSettingsDraft;
  contextValue?: FindLocationsContextValue;
}): {
  onNext: () => void;
  services: FindLocationsServices;
  changeContext: (overrides: Partial<FindLocationsContextValue>) => void;
} {
  const onNext = vi.fn();
  const { changeContext } = renderInFindLocationsContext(
    <ChooseAddressHarness initialDraft={initialDraft} onNext={onNext} />,
    contextValue,
  );
  return {
    onNext,
    services: contextValue.services,
    changeContext: (overrides) => {
      changeContext({ ...contextValue, ...overrides });
    },
  };
}

function _addColumnOptionNames(): string[] {
  const combobox = screen.getByRole("combobox", { name: "Add a column" });
  fireEvent.click(combobox);
  fireEvent.focus(combobox);
  const dropdown = getMantineSelectDropdown("Add a column");
  return within(dropdown)
    .queryAllByRole("option", { hidden: true })
    .map((option) => {
      return option.textContent ?? "";
    });
}

/** The chosen columns' names, in the order shown. */
function _chosenColumnNames(): string[] {
  return screen.getAllByRole("button", { name: /^Remove / }).map((button) => {
    return (button.getAttribute("aria-label") ?? "").replace("Remove ", "");
  });
}

function _exampleTexts(): string[] {
  const list = screen.getByRole("list", {
    name: "Examples from the first rows",
  });
  return within(list)
    .getAllByRole("listitem")
    .map((item) => {
      return item.textContent ?? "";
    });
}

describe("ChooseAddressStep", () => {
  afterEach(() => {
    resetFindLocationsTestState();
  });

  it("shows examples joined in the chosen column order", async () => {
    const { services } = _renderStep({ initialDraft: TEST_DRAFT });

    await waitFor(() => {
      expect(_exampleTexts()[0]).toBe("Calle Falsa 123, Miraflores, Lima");
    });
    expect(services.collectAddressChains).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: TEST_WORKSPACE_ID,
        onlyMissing: false,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Move district up" }));

    await waitFor(() => {
      expect(_exampleTexts()[0]).toBe("Miraflores, Calle Falsa 123, Lima");
    });
  });

  it("never shows one person's example addresses to the next", async () => {
    const { changeContext } = _renderStep({ initialDraft: TEST_DRAFT });
    await waitFor(() => {
      expect(_exampleTexts()).toHaveLength(3);
    });

    changeContext({
      userId: "another person",
      services: createFakeServices({
        collectAddressChains: vi.fn(() => {
          return new Promise<never>(() => {});
        }),
      }),
    });

    expect(screen.getByLabelText("Reading examples")).toBeInTheDocument();
    expect(screen.queryByText(/Calle Falsa 123/)).not.toBeInTheDocument();
  });

  it("says when the chosen columns hold no addresses", async () => {
    const services = createFakeServices({
      collectAddressChains: vi.fn(async (options) => {
        return { ...collectFromTestRows(options), chains: [] };
      }),
    });
    _renderStep({
      initialDraft: TEST_DRAFT,
      contextValue: createTestContextValue({ services }),
    });

    expect(
      await screen.findByText(
        "The chosen columns hold no addresses. Choose other columns.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Choose a column to see examples."),
    ).not.toBeInTheDocument();
  });

  it("asks for a column when none is chosen", () => {
    _renderStep({ initialDraft: { ...TEST_DRAFT, addressColumnIds: [] } });

    expect(
      screen.getByText("Choose a column to see examples."),
    ).toBeInTheDocument();
  });

  it("adds and removes address columns", () => {
    _renderStep({ initialDraft: TEST_DRAFT });
    const chosenList = screen.getByRole("list", {
      name: "Address columns, most specific first",
    });

    pickMantineSelectOption("Add a column", "site");
    expect(within(chosenList).getAllByRole("listitem")).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Remove street" }));

    expect(within(chosenList).getAllByRole("listitem")).toHaveLength(3);
  });

  // A browser drops focus from a button that becomes natively disabled.
  it.each([{ button: "Move district up" }, { button: "Move district down" }])(
    "keeps focus on $button once it can go no further",
    ({ button }) => {
      _renderStep({ initialDraft: TEST_DRAFT });
      const moveButton = screen.getByRole("button", { name: button });
      moveButton.focus();

      fireEvent.click(moveButton);
      const orderAtTheEnd = _chosenColumnNames();
      fireEvent.click(moveButton);

      expect(moveButton).toHaveFocus();
      expect(moveButton).toBeEnabled();
      expect(moveButton).toHaveAttribute("aria-disabled", "true");
      expect(_chosenColumnNames()).toEqual(orderAtTheEnd);
    },
  );

  it("moves focus to the nearest column when one is removed", () => {
    _renderStep({ initialDraft: TEST_DRAFT });
    const remove = (columnName: string) => {
      const button = screen.getByRole("button", {
        name: `Remove ${columnName}`,
      });
      button.focus();
      fireEvent.click(button);
    };

    remove("district");
    expect(screen.getByRole("button", { name: "Remove city" })).toHaveFocus();
    remove("city");
    expect(screen.getByRole("button", { name: "Remove street" })).toHaveFocus();
    remove("street");
    expect(
      screen.getByRole("combobox", { name: "Add a column" }),
    ).toHaveFocus();
  });

  it("moves focus to the select when the only column there is was removed", () => {
    _renderStep({
      initialDraft: { ...TEST_DRAFT, addressColumnIds: [STREET_COLUMN.id] },
      contextValue: createTestContextValue({ columns: [STREET_COLUMN] }),
    });

    fireEvent.click(screen.getByRole("button", { name: "Remove street" }));

    expect(
      screen.getByRole("combobox", { name: "Add a column" }),
    ).toHaveFocus();
  });

  it("never offers the filled latitude, longitude, or location_match columns", () => {
    _renderStep({
      initialDraft: TEST_DRAFT,
      contextValue: createTestContextValue({
        columns: [
          ...TEST_COLUMNS,
          LATITUDE_COLUMN,
          LONGITUDE_COLUMN,
          LOCATION_MATCH_COLUMN,
        ],
        saved: makeSavedSettings(),
      }),
    });

    // TEST_DRAFT already holds street, district, and city.
    expect(_addColumnOptionNames()).toEqual(["site"]);
  });

  it("waits for a country before going on", () => {
    const { onNext } = _renderStep({
      initialDraft: { ...TEST_DRAFT, countryCode: undefined },
    });
    const nextButton = screen.getByRole("button", { name: "Next" });

    expect(nextButton).toBeDisabled();
    pickMantineSelectOption("Country", "Peru");
    fireEvent.click(nextButton);

    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("goes on without a column the dataset no longer has", () => {
    const onDraftChange = vi.fn();
    renderInFindLocationsContext(
      <ChooseAddressStep
        draft={{
          ...TEST_DRAFT,
          addressColumnIds: [
            LATITUDE_COLUMN.id,
            ...TEST_DRAFT.addressColumnIds,
          ],
        }}
        onDraftChange={onDraftChange}
        onNext={vi.fn()}
      />,
      createTestContextValue(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(onDraftChange).toHaveBeenCalledWith(TEST_DRAFT);
  });

  it("waits for a column when the dataset has none of the chosen ones", () => {
    _renderStep({
      initialDraft: { ...TEST_DRAFT, addressColumnIds: [LATITUDE_COLUMN.id] },
    });

    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("says how to go on when the examples cannot be read", async () => {
    const services = createFakeServices({
      collectAddressChains: vi.fn(async () => {
        throw new Error("The read failed");
      }),
    });
    _renderStep({
      initialDraft: TEST_DRAFT,
      contextValue: createTestContextValue({ services }),
    });

    expect(
      await screen.findByText(
        "The examples could not be read. Close this window and try again.",
      ),
    ).toBeInTheDocument();
  });

  it("keeps no addresses cached once the page closes", async () => {
    _renderStep({ initialDraft: TEST_DRAFT });
    await waitFor(() => {
      expect(_exampleTexts()).toHaveLength(3);
    });

    cleanup();

    await waitFor(() => {
      expect(TEST_QUERY_CLIENT.getQueryCache().getAll()).toEqual([]);
    });
  });
});
