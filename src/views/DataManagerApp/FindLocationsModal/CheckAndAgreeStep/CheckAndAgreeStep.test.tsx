import { afterEach, describe, expect, it, vi } from "vitest";
import { createExpectedGeocodeBinding } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { act, cleanup, fireEvent, screen, waitFor } from "@/test-utils";
import {
  CITY_COLUMN,
  DISTRICT_COLUMN,
  makeChain,
  makeRunSummary,
  makeSavedSettings,
  SAN_ISIDRO_CHAIN,
  TEST_COLUMNS,
  TEST_DATASET_ID,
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
import { CheckAndAgreeStep } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/CheckAndAgreeStep";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { CollectAddressChainsResult } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type {
  AgreedRunSummary,
  FindLocationsServices,
  SavedAddressSettings,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { FindLocationsContextValue } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";

function _renderStep(
  contextOverrides: Partial<FindLocationsContextValue> = {},
) {
  const contextValue = createTestContextValue(contextOverrides);
  let agreementCount = 0;
  const beginAgreement = vi.fn(() => {
    agreementCount += 1;
    return `agreement ${agreementCount}`;
  });
  const onAgreed = vi.fn<(summary: AgreedRunSummary) => void>();
  const { changeContext } = renderInFindLocationsContext(
    <CheckAndAgreeStep
      draft={TEST_DRAFT}
      onBack={vi.fn()}
      beginAgreement={beginAgreement}
      onAgreed={onAgreed}
    />,
    contextValue,
  );
  return {
    beginAgreement,
    onAgreed,
    services: contextValue.services,
    changeContext: (overrides: Partial<FindLocationsContextValue>) => {
      changeContext({ ...contextValue, ...overrides });
    },
  };
}

/** Collects the test rows, with `overrides` in place of what they hold. */
function _collectWith(
  overrides: Partial<CollectAddressChainsResult>,
): FindLocationsServices["collectAddressChains"] {
  return vi.fn(async (options) => {
    return { ...collectFromTestRows(options), ...overrides };
  });
}

function _getAgreeButton(): HTMLElement {
  return screen.getByRole("button", { name: "Agree and preview" });
}

/** Waits for the counts, then presses "Agree and preview". */
async function _agree(): Promise<void> {
  await screen.findByRole("row", { name: "Rows 4" });
  fireEvent.click(_getAgreeButton());
}

function _expectNoAddressSent(services: FindLocationsServices): void {
  expect(services.searchAddress).not.toHaveBeenCalled();
  expect(services.startRun).not.toHaveBeenCalled();
}

afterEach(() => {
  resetFindLocationsTestState();
});

describe("what the page shows", () => {
  it("names the outside service and counts what the run needs", async () => {
    _renderStep();

    expect(
      await screen.findByRole("row", { name: "Rows 4" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("row", { name: "Distinct addresses 3" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("row", { name: "Already looked up 0" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("row", { name: "Lookups this run needs 3" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("row", { name: "Lookups left this month 500" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Geoapify, an outside location service/),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Calle Falsa 123, Miraflores, Lima, Peru"),
    ).toBeInTheDocument();
  });

  it("counts only addresses not looked up yet when the settings stay", async () => {
    const services = createFakeServices({
      collectAddressChains: _collectWith({
        chains: [SAN_ISIDRO_CHAIN],
        missingAddressCount: 1,
      }),
    });
    _renderStep({ services, saved: makeSavedSettings() });

    expect(
      await screen.findByRole("row", { name: "Already looked up 2" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("row", { name: "Lookups this run needs 1" }),
    ).toBeInTheDocument();
    expect(services.collectAddressChains).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: TEST_WORKSPACE_ID,
        onlyMissing: true,
      }),
    );
    expect(
      screen.queryByText(/discards the locations already found/),
    ).not.toBeInTheDocument();
  });

  it("warns that a new country discards the locations already found", async () => {
    const { services } = _renderStep({
      saved: makeSavedSettings({ countryCode: "cl" }),
    });

    expect(
      await screen.findByText(/discards the locations already found/),
    ).toBeInTheDocument();
    expect(services.collectAddressChains).toHaveBeenCalledWith(
      expect.objectContaining({ onlyMissing: false }),
    );
  });

  it("counts again and warns when the saved settings change meanwhile", async () => {
    const { changeContext, services } = _renderStep({
      saved: makeSavedSettings(),
    });
    await screen.findByRole("row", { name: "Rows 4" });

    changeContext({
      saved: makeSavedSettings({
        addressColumnIds: [CITY_COLUMN.id],
        updatedAt: "2026-12-20T11:00:00.000001+00:00",
      }),
    });

    expect(
      await screen.findByText(/discards the locations already found/),
    ).toBeInTheDocument();
    expect(services.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it("counts again when the same settings were saved again elsewhere", async () => {
    const { changeContext, services } = _renderStep({
      saved: makeSavedSettings(),
    });
    await screen.findByRole("row", { name: "Rows 4" });

    // Saving another country and then this one again discards every location.
    changeContext({
      saved: makeSavedSettings({
        updatedAt: "2026-12-20T11:00:00.000001+00:00",
      }),
    });

    await waitFor(() => {
      expect(services.collectAddressChains).toHaveBeenCalledTimes(2);
    });
  });

  it("never shows one person's addresses to the next", async () => {
    const { changeContext } = _renderStep();
    await screen.findByRole("row", { name: "Rows 4" });

    changeContext({
      userId: "another person",
      services: createFakeServices({
        collectAddressChains: vi.fn(() => {
          return new Promise<never>(() => {});
        }),
      }),
    });

    expect(screen.getByLabelText("Counting addresses")).toBeInTheDocument();
    expect(screen.queryByText(/Calle Falsa 123/)).not.toBeInTheDocument();
    expect(_getAgreeButton()).toBeDisabled();
  });
});

describe("when there is nothing to agree to", () => {
  it.each<{
    label: string;
    collected: Partial<CollectAddressChainsResult>;
    text: RegExp;
  }>([
    {
      label: "every address was looked up",
      collected: { chains: [], missingAddressCount: 0 },
      text: /Every address in this dataset has already been looked up/,
    },
    {
      label: "the chosen columns are blank",
      collected: {
        chains: [],
        missingAddressCount: 0,
        distinctAddressCount: 0,
      },
      text: /The chosen columns hold no addresses/,
    },
  ])("says so when $label", async ({ collected, text }) => {
    _renderStep({
      saved: makeSavedSettings(),
      services: createFakeServices({
        collectAddressChains: _collectWith(collected),
      }),
    });

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(_getAgreeButton()).toBeDisabled();
  });

  it("says how to go on when the addresses cannot be counted", async () => {
    _renderStep({
      services: createFakeServices({
        getAllowance: vi.fn(async () => {
          throw new Error("The read failed");
        }),
      }),
    });

    expect(
      await screen.findByText("The addresses could not be counted"),
    ).toBeInTheDocument();
    expect(_getAgreeButton()).toBeDisabled();
  });

  it("asks for a new choice when an address column is gone", async () => {
    const { changeContext, services } = _renderStep();
    await screen.findByRole("row", { name: "Rows 4" });

    changeContext({
      choices: TEST_COLUMNS.filter((column) => {
        return column !== DISTRICT_COLUMN;
      }),
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Part of the address is missing",
    );
    expect(_getAgreeButton()).toBeDisabled();
    expect(services.collectAddressChains).toHaveBeenCalledTimes(1);
  });
});

describe("the size limit of one address", () => {
  function _renderWithAddress(addressText: string) {
    return _renderStep({
      services: createFakeServices({
        collectAddressChains: _collectWith({
          chains: [makeChain({ addressText }), SAN_ISIDRO_CHAIN],
        }),
      }),
    });
  }

  it("lets the person agree to an address of exactly 2,000 bytes", async () => {
    _renderWithAddress("é".repeat(1000));
    await screen.findByRole("row", { name: "Rows 4" });

    expect(_getAgreeButton()).toBeEnabled();
  });

  it("refuses the whole selection for one address of 2,001 bytes", async () => {
    const { beginAgreement, services } = _renderWithAddress(
      `${"é".repeat(1000)}a`,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "These addresses cannot be sent",
    );
    expect(screen.queryByText("Examples of what is sent")).toBeNull();
    expect(_getAgreeButton()).toBeDisabled();
    fireEvent.click(_getAgreeButton());

    expect(beginAgreement).not.toHaveBeenCalled();
    expect(services.saveSettings).not.toHaveBeenCalled();
    _expectNoAddressSent(services);
  });
});

describe("agreeing", () => {
  it("saves nothing until Agree, then hands on exactly what was saved", async () => {
    const { beginAgreement, onAgreed, services } = _renderStep();
    await screen.findByRole("row", { name: "Rows 4" });
    expect(services.saveSettings).not.toHaveBeenCalled();
    expect(beginAgreement).not.toHaveBeenCalled();

    fireEvent.click(_getAgreeButton());

    await waitFor(() => {
      expect(onAgreed).toHaveBeenCalledTimes(1);
    });
    expect(services.saveSettings).toHaveBeenCalledWith({
      datasetId: TEST_DATASET_ID,
      addressColumnIds: TEST_DRAFT.addressColumnIds,
      countryCode: "pe",
      language: "en",
    });
    const saved: SavedAddressSettings = await vi.mocked(services.saveSettings)
      .mock.results[0]!.value;
    expect(onAgreed).toHaveBeenCalledWith({
      ...makeRunSummary(),
      agreementId: "agreement 1",
      expectedBinding: createExpectedGeocodeBinding(saved),
      services,
    });
    expect(services.refreshLocatedDataset).toHaveBeenCalledTimes(1);
    _expectNoAddressSent(services);
  });

  it("begins the agreement before it saves", async () => {
    const { beginAgreement, onAgreed, services } = _renderStep();

    await _agree();
    await waitFor(() => {
      expect(onAgreed).toHaveBeenCalled();
    });

    expect(beginAgreement.mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(services.saveSettings).mock.invocationCallOrder[0]!,
    );
  });

  it("saves once when Agree is double-clicked", async () => {
    const { beginAgreement, onAgreed, services } = _renderStep();
    await screen.findByRole("row", { name: "Rows 4" });
    const agreeButton = _getAgreeButton();

    // Both presses arrive before the button is drawn as loading.
    act(() => {
      agreeButton.click();
      agreeButton.click();
    });

    await waitFor(() => {
      expect(onAgreed).toHaveBeenCalledTimes(1);
    });
    expect(beginAgreement).toHaveBeenCalledTimes(1);
    expect(services.saveSettings).toHaveBeenCalledTimes(1);
  });

  it("keeps showing what was agreed to while the saved settings reload", async () => {
    const { changeContext, services } = _renderStep({
      saved: makeSavedSettings({ countryCode: "cl" }),
      services: createFakeServices({
        refreshLocatedDataset: vi.fn(() => {
          return new Promise<void>(() => {});
        }),
      }),
    });
    await _agree();
    await waitFor(() => {
      expect(services.refreshLocatedDataset).toHaveBeenCalled();
    });

    changeContext({
      saved: makeSavedSettings({
        updatedAt: "2026-12-20T11:00:00.000001+00:00",
      }),
    });

    expect(screen.getByRole("row", { name: "Rows 4" })).toBeInTheDocument();
    expect(services.collectAddressChains).toHaveBeenCalledTimes(1);
  });

  it("caches no addresses after the page closes", async () => {
    const { onAgreed } = _renderStep();
    await _agree();
    await waitFor(() => {
      expect(onAgreed).toHaveBeenCalled();
    });
    expect(TEST_QUERY_CLIENT.getMutationCache().getAll()).toEqual([]);

    cleanup();

    await waitFor(() => {
      expect(TEST_QUERY_CLIENT.getQueryCache().getAll()).toEqual([]);
    });
  });

  it("puts no address in a cache key", async () => {
    _renderStep();
    await screen.findByRole("row", { name: "Rows 4" });

    const cacheKeys = JSON.stringify(
      TEST_QUERY_CLIENT.getQueryCache()
        .getAll()
        .map(({ queryKey }) => {
          return queryKey;
        }),
    );

    expect(cacheKeys).toContain(TEST_DATASET_ID);
    expect(cacheKeys).not.toMatch(/calle falsa/i);
  });
});

describe("when the save is refused", () => {
  it.each<{ hint: DatasetGeocodingBinding.SaveErrorHint; text: string }>([
    {
      hint: "dataset_editor_required",
      text: "You no longer have edit access to this dataset.",
    },
    {
      hint: "data_sources_editor_required",
      text: "you need edit access to Data Sources",
    },
    {
      hint: "dataset_source_unsupported",
      text: "made from other datasets",
    },
    {
      hint: "geocoding_settings_invalid",
      text: "The address columns, country, or language were not accepted.",
    },
    {
      hint: "column_not_in_dataset",
      text: "One of the address columns is no longer in this dataset.",
    },
  ])("explains $hint and sends no address", async ({ hint, text }) => {
    const { onAgreed, services } = _renderStep({
      services: createFakeServices({
        saveSettings: vi.fn(async () => {
          throw Object.assign(new Error("private database text"), { hint });
        }),
      }),
    });

    await _agree();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Your address settings were not saved");
    expect(alert).toHaveTextContent(text);
    expect(alert).not.toHaveTextContent("private database text");
    expect(onAgreed).not.toHaveBeenCalled();
    _expectNoAddressSent(services);
  });

  it("does not claim that an unanswered save failed, and needs a new agreement", async () => {
    const services = createFakeServices();
    vi.mocked(services.saveSettings).mockRejectedValueOnce(
      new Error("private transport text"),
    );
    const { onAgreed } = _renderStep({ services });

    await _agree();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "We could not confirm that your address settings were saved",
    );
    expect(alert).not.toHaveTextContent("private transport text");
    fireEvent.click(_getAgreeButton());

    await waitFor(() => {
      expect(onAgreed).toHaveBeenCalledWith(
        expect.objectContaining({ agreementId: "agreement 2" }),
      );
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("when the save worked but the dataset did not reload", () => {
  it("tries only the reload again and keeps the same agreement", async () => {
    const services = createFakeServices();
    vi.mocked(services.refreshLocatedDataset).mockRejectedValueOnce(
      new Error("The refresh failed"),
    );
    const { onAgreed } = _renderStep({ services });

    await _agree();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your address settings were saved, but the dataset could not be reloaded",
    );
    expect(onAgreed).not.toHaveBeenCalled();
    expect(_getAgreeButton()).toBeDisabled();
    _expectNoAddressSent(services);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => {
      expect(onAgreed).toHaveBeenCalledWith(
        expect.objectContaining({ agreementId: "agreement 1" }),
      );
    });
    expect(services.saveSettings).toHaveBeenCalledTimes(1);
    expect(services.refreshLocatedDataset).toHaveBeenCalledTimes(2);
  });

  it("goes no further when access ended by the time it reloaded", async () => {
    const services = createFakeServices();
    vi.mocked(services.getDatasetColumns).mockRejectedValueOnce(
      new Error("Access ended"),
    );
    const { onAgreed } = _renderStep({ services });

    await _agree();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "the dataset could not be reloaded",
    );
    expect(onAgreed).not.toHaveBeenCalled();
    _expectNoAddressSent(services);
  });

  it("goes no further when the reloaded dataset lacks an address column", async () => {
    const services = createFakeServices();
    vi.mocked(services.getDatasetColumns).mockResolvedValueOnce([
      CITY_COLUMN,
      DISTRICT_COLUMN,
    ]);
    const { onAgreed } = _renderStep({ services });

    await _agree();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "One of the address columns is no longer in this dataset.",
    );
    expect(onAgreed).not.toHaveBeenCalled();
    _expectNoAddressSent(services);
  });
});

describe("when the session ends after the person agreed", () => {
  it("clears what they agreed to and offers no retry", async () => {
    const services = createFakeServices();
    vi.mocked(services.refreshLocatedDataset).mockRejectedValueOnce(
      new Error("The refresh failed"),
    );
    const { changeContext, onAgreed } = _renderStep({ services });
    await _agree();
    await screen.findByRole("button", { name: "Try again" });

    changeContext({
      userId: "another person",
      services: createFakeServices({
        collectAddressChains: vi.fn(() => {
          return new Promise<never>(() => {});
        }),
      }),
    });

    expect(screen.queryByText(/Calle Falsa 123/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The earlier agreement has ended",
    );
    expect(_getAgreeButton()).toBeDisabled();
    expect(onAgreed).not.toHaveBeenCalled();
  });

  it("lets the next person agree while the earlier save is still open", async () => {
    const earlierSave = Promise.withResolvers<SavedAddressSettings>();
    const { changeContext, onAgreed } = _renderStep({
      services: createFakeServices({
        saveSettings: vi.fn(() => {
          return earlierSave.promise;
        }),
      }),
    });
    await _agree();
    const nextServices = createFakeServices({
      refreshLocatedDataset: vi.fn(async () => {
        throw new Error("The refresh failed");
      }),
    });

    changeContext({ userId: "another person", services: nextServices });
    await _agree();
    await screen.findByRole("button", { name: "Try again" });
    // The earlier save's late answer must not replace the newer one.
    await act(async () => {
      earlierSave.reject(new Error("The session ended"));
    });

    expect(nextServices.saveSettings).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your address settings were saved, but the dataset could not be reloaded",
    );
    expect(onAgreed).not.toHaveBeenCalled();
  });
});
