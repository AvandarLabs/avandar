import { afterEach, describe, expect, it, vi } from "vitest";
import { createExpectedGeocodeBinding } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { act, cleanup, fireEvent, screen, waitFor } from "@/test-utils";
import {
  CITY_COLUMN,
  DISTRICT_COLUMN,
  makeRunSummary,
  makeSavedSettings,
  TEST_DATASET_ID,
  TEST_DRAFT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  resetFindLocationsTestState,
  TEST_QUERY_CLIENT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import { createFakeServices } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import {
  renderStep,
  getAgreeButton,
  agree,
  expectNoAddressSent,
} from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/__tests__/CheckAndAgreeStep.fixtures";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { SavedAddressSettings } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

afterEach(() => {
  resetFindLocationsTestState();
});

describe("agreeing", () => {
  it("saves nothing until Agree, then hands on exactly what was saved", async () => {
    const { beginAgreement, onAgreed, services } = renderStep();
    await screen.findByRole("row", { name: "Rows 4" });
    expect(services.saveSettings).not.toHaveBeenCalled();
    expect(beginAgreement).not.toHaveBeenCalled();

    fireEvent.click(getAgreeButton());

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
    expectNoAddressSent(services);
  });

  it("begins the agreement before it saves", async () => {
    const { beginAgreement, onAgreed, services } = renderStep();

    await agree();
    await waitFor(() => {
      expect(onAgreed).toHaveBeenCalled();
    });

    expect(beginAgreement.mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(services.saveSettings).mock.invocationCallOrder[0]!,
    );
  });

  it("saves once when Agree is double-clicked", async () => {
    const { beginAgreement, onAgreed, services } = renderStep();
    await screen.findByRole("row", { name: "Rows 4" });
    const agreeButton = getAgreeButton();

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
    const { changeContext, services } = renderStep({
      saved: makeSavedSettings({ countryCode: "cl" }),
      services: createFakeServices({
        refreshLocatedDataset: vi.fn(() => {
          return new Promise<void>(() => {});
        }),
      }),
    });
    await agree();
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
    const { onAgreed } = renderStep();
    await agree();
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
    renderStep();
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
    const { onAgreed, services } = renderStep({
      services: createFakeServices({
        saveSettings: vi.fn(async () => {
          throw Object.assign(new Error("private database text"), { hint });
        }),
      }),
    });

    await agree();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Your address settings were not saved");
    expect(alert).toHaveTextContent(text);
    expect(alert).not.toHaveTextContent("private database text");
    expect(onAgreed).not.toHaveBeenCalled();
    expectNoAddressSent(services);
  });

  it("does not claim that an unanswered save failed, and needs a new agreement", async () => {
    const services = createFakeServices();
    vi.mocked(services.saveSettings).mockRejectedValueOnce(
      new Error("private transport text"),
    );
    const { onAgreed } = renderStep({ services });

    await agree();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "We could not confirm that your address settings were saved",
    );
    expect(alert).not.toHaveTextContent("private transport text");
    fireEvent.click(getAgreeButton());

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
    const { onAgreed } = renderStep({ services });

    await agree();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your address settings were saved, but the dataset could not be reloaded",
    );
    expect(onAgreed).not.toHaveBeenCalled();
    expect(getAgreeButton()).toBeDisabled();
    expectNoAddressSent(services);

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
    const { onAgreed } = renderStep({ services });

    await agree();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "the dataset could not be reloaded",
    );
    expect(onAgreed).not.toHaveBeenCalled();
    expectNoAddressSent(services);
  });

  it("goes no further when the reloaded dataset lacks an address column", async () => {
    const services = createFakeServices();
    vi.mocked(services.getDatasetColumns).mockResolvedValueOnce([
      CITY_COLUMN,
      DISTRICT_COLUMN,
    ]);
    const { onAgreed } = renderStep({ services });

    await agree();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "One of the address columns is no longer in this dataset.",
    );
    expect(onAgreed).not.toHaveBeenCalled();
    expectNoAddressSent(services);
  });
});

describe("when the session ends after the person agreed", () => {
  it("clears what they agreed to and offers no retry", async () => {
    const services = createFakeServices();
    vi.mocked(services.refreshLocatedDataset).mockRejectedValueOnce(
      new Error("The refresh failed"),
    );
    const { changeContext, onAgreed } = renderStep({ services });
    await agree();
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
    expect(getAgreeButton()).toBeDisabled();
    expect(onAgreed).not.toHaveBeenCalled();
  });

  it("lets the next person agree while the earlier save is still open", async () => {
    const earlierSave = Promise.withResolvers<SavedAddressSettings>();
    const { changeContext, onAgreed } = renderStep({
      services: createFakeServices({
        saveSettings: vi.fn(() => {
          return earlierSave.promise;
        }),
      }),
    });
    await agree();
    const nextServices = createFakeServices({
      refreshLocatedDataset: vi.fn(async () => {
        throw new Error("The refresh failed");
      }),
    });

    changeContext({ userId: "another person", services: nextServices });
    await agree();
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
