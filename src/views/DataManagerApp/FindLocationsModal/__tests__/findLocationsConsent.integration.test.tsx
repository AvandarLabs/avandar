import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@/test-utils";
import {
  CITY_COLUMN,
  DISTRICT_COLUMN,
  makeSavedSettings,
  SITE_COLUMN,
  STREET_COLUMN,
  TEST_DATASET_ID,
  TEST_JOB_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  agreeAndWaitForPreview,
  goToAgreement,
  renderFlow,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.flow.fixtures";
import {
  makeSavedSettingsQuery,
  resetFindLocationsTestState,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import { createFakeServices } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import type {
  FindLocationsServices,
  SavedAddressSettings,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

vi.mock(
  "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMap/PreviewMap",
  () => {
    return {
      PreviewMap: () => {
        return null;
      },
    };
  },
);

/** Fake services of a dataset that has `saved` as its address settings. */
function _createServicesWithSettings({
  saved,
  overrides = {},
}: {
  saved: SavedAddressSettings;
  overrides?: Partial<FindLocationsServices>;
}): FindLocationsServices {
  return createFakeServices({
    getSavedSettingsQuery: vi.fn(() => {
      return makeSavedSettingsQuery(saved);
    }),
    ...overrides,
  });
}

afterEach(resetFindLocationsTestState);

describe("consent to find locations", () => {
  it("sends no address anywhere until the person agrees", async () => {
    const services = createFakeServices();
    renderFlow({ services });

    await goToAgreement();

    expect(services.searchAddress).not.toHaveBeenCalled();
    expect(services.saveSettings).not.toHaveBeenCalled();
    expect(services.startRun).not.toHaveBeenCalled();
    expect(services.wake).not.toHaveBeenCalled();
    expect(services.recordConsent).not.toHaveBeenCalled();
  });

  it("saves the agreed settings before it looks up any address", async () => {
    const services = createFakeServices();
    renderFlow({ services });
    await goToAgreement();

    await agreeAndWaitForPreview();

    expect(screen.getAllByText("Exact address")).toHaveLength(2);
    expect(services.saveSettings).toHaveBeenCalledWith({
      datasetId: TEST_DATASET_ID,
      addressColumnIds: [STREET_COLUMN.id, DISTRICT_COLUMN.id, CITY_COLUMN.id],
      countryCode: "pe",
      language: "en",
    });
    expect(services.saveSettings).toHaveBeenCalledBefore(
      vi.mocked(services.searchAddress),
    );
    expect(services.startRun).not.toHaveBeenCalled();
    expect(services.recordConsent).not.toHaveBeenCalled();
  });

  it("logs consent once when the run starts", async () => {
    const services = createFakeServices();
    const { onRunStarted, onClose } = renderFlow({ services });
    await goToAgreement();
    await agreeAndWaitForPreview();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const startButton = await screen.findByRole("button", {
      name: "Find locations",
    });

    fireEvent.click(startButton);
    fireEvent.click(startButton);

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
    expect(onRunStarted).toHaveBeenCalledExactlyOnceWith(TEST_JOB_ID);
    expect(services.startRun).toHaveBeenCalledTimes(1);
    expect(services.recordConsent).toHaveBeenCalledTimes(1);
  });

  it("looks nothing up again when the person returns from the last page", async () => {
    const services = createFakeServices();
    renderFlow({ services });
    await goToAgreement();
    await agreeAndWaitForPreview();
    const searchCount = vi.mocked(services.searchAddress).mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByRole("heading", { name: "Ready to find locations" });

    fireEvent.click(screen.getByRole("button", { name: "Back" }));

    expect(await screen.findAllByText("Exact address")).toHaveLength(2);
    expect(services.searchAddress).toHaveBeenCalledTimes(searchCount);
  });

  it("asks for a new agreement after the person goes back to the address", async () => {
    const services = createFakeServices();
    renderFlow({ services });
    await goToAgreement();
    await agreeAndWaitForPreview();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));

    fireEvent.click(await screen.findByRole("button", { name: "Next" }));

    await screen.findByRole("heading", { name: "Check what will be sent" });
    expect(services.saveSettings).toHaveBeenCalledTimes(1);
    expect(services.startRun).not.toHaveBeenCalled();
  });
});

describe("where the flow opens", () => {
  it("opens at the agreement for saved settings", async () => {
    renderFlow({
      services: _createServicesWithSettings({ saved: makeSavedSettings() }),
      initialStep: "confirm",
    });

    expect(
      await screen.findByRole("heading", { name: "Check what will be sent" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("row", { name: "Rows 4" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/discards the locations already found/),
    ).not.toBeInTheDocument();
  });

  it("opens at the address when nothing is saved", async () => {
    renderFlow({ services: createFakeServices(), initialStep: "confirm" });

    expect(
      await screen.findByRole("heading", {
        name: "Which columns hold the address?",
      }),
    ).toBeInTheDocument();
  });

  it("opens at the address when a saved column is gone", async () => {
    renderFlow({
      services: _createServicesWithSettings({
        saved: makeSavedSettings(),
        overrides: {
          getDatasetColumns: vi.fn(async () => {
            return [SITE_COLUMN, STREET_COLUMN, DISTRICT_COLUMN];
          }),
        },
      }),
      initialStep: "confirm",
    });

    expect(
      await screen.findByRole("heading", {
        name: "Which columns hold the address?",
      }),
    ).toBeInTheDocument();
  });
});
