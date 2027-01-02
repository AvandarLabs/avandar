/** Saved settings that change elsewhere while the agreement page is open. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { createExpectedGeocodeBinding } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import { pickMantineSelectOption } from "@/test-utils/pickMantineSelectOption";
import {
  CITY_COLUMN,
  DISTRICT_COLUMN,
  makeSavedSettings,
  STREET_COLUMN,
  TEST_DATASET_ID,
  TEST_DRAFT,
  TEST_USER_ID,
  TEST_WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  agreeAndWaitForPreview,
  goToAgreement,
  renderFlow,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.flow.fixtures";
import {
  makeSettingsQueryFromServer,
  resetFindLocationsTestState,
  TEST_QUERY_CLIENT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import { createFakeServices } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import {
  getJobTicket,
  signInForJobs,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import { invalidateLocatedDatasetQueries } from "@/views/DataManagerApp/FindLocationsModal/invalidateLocatedDatasetQueries/invalidateLocatedDatasetQueries";
import type { User } from "$/models/User/User";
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

const DISCARD_WARNING = {
  name: "These settings replace the saved ones",
} as const;
const SAVED_LATER = "2026-12-20T11:00:00.000001+00:00";

/** What the server holds, and whether it answers. Tests change it. */
type TestServer = { saved: SavedAddressSettings | null; isDown: boolean };

/**
 * The services of one window on `server`, whose save changes the server, with
 * the refresh the app runs.
 */
function _createWindowServices(
  options: Readonly<{
    server: TestServer;
    overrides?: Partial<FindLocationsServices>;
  }>,
): FindLocationsServices {
  const { server, overrides = {} } = options;
  const savedQuery = makeSettingsQueryFromServer(async () => {
    if (server.isDown) {
      throw new Error("Made-up outage");
    }
    return server.saved;
  });
  const { saveSettings } = createFakeServices();
  return createFakeServices({
    getSavedSettingsQuery: () => {
      return savedQuery;
    },
    saveSettings: vi.fn(async (draft) => {
      server.saved = await saveSettings(draft);
      return server.saved;
    }),
    refreshLocatedDataset: () => {
      return invalidateLocatedDatasetQueries(TEST_QUERY_CLIENT, {
        datasetId: TEST_DATASET_ID,
        workspaceId: TEST_WORKSPACE_ID,
        ticket: getJobTicket(),
      });
    },
    ...overrides,
  });
}

/** Opens the agreement page over the settings `server` holds. */
async function _openAgreement(services: FindLocationsServices): Promise<void> {
  renderFlow({ services, initialStep: "confirm" });
  await screen.findByRole("row", { name: "Rows 4" });
}

function _pressAgree(): void {
  fireEvent.click(screen.getByRole("button", { name: "Agree and preview" }));
}

/** Waits until the page says why nothing was saved and may be agreed again. */
async function _waitForNewAgreement(): Promise<void> {
  expect(
    await screen.findByText(/saved settings changed somewhere else/),
  ).toBeInTheDocument();
  await waitFor(() => {
    expect(
      screen.getByRole("button", { name: "Agree and preview" }),
    ).toBeEnabled();
  });
  await screen.findByRole("row", { name: "Rows 4" });
}

beforeEach(async () => {
  await signInForJobs(TEST_USER_ID as User.Id);
  vi.spyOn(LocationReadScope, "authorizeDatasetRead").mockImplementation(
    async () => {
      return LocationReadScope.capture({
        userId: TEST_USER_ID as User.Id,
        workspaceId: TEST_WORKSPACE_ID,
        datasetId: TEST_DATASET_ID,
        platform: "web",
      });
    },
  );
});

afterEach(() => {
  resetFindLocationsTestState();
  vi.restoreAllMocks();
  JobSession.__resetForTests();
  JobTransport.__resetForTests();
});

describe("agreeing over settings another window saved", () => {
  it("keeps the other window's settings until the person agrees to replace them", async () => {
    const server: TestServer = { saved: makeSavedSettings(), isDown: false };
    const services = _createWindowServices({ server });
    await _openAgreement(services);
    await _createWindowServices({ server }).saveSettings({
      datasetId: TEST_DATASET_ID,
      addressColumnIds: TEST_DRAFT.addressColumnIds,
      countryCode: "cl",
      language: "en",
    });

    _pressAgree();

    await screen.findByRole("heading", DISCARD_WARNING);
    expect(services.saveSettings).not.toHaveBeenCalled();
    expect(server.saved?.countryCode).toBe("cl");

    await _waitForNewAgreement();
    await agreeAndWaitForPreview();

    expect(services.saveSettings).toHaveBeenCalledTimes(1);
    expect(server.saved?.countryCode).toBe("pe");
  });

  it.each([
    {
      change: "the country",
      saved: makeSavedSettings({ countryCode: "cl" }),
      isDiscarding: true,
    },
    {
      change: "the address columns",
      saved: makeSavedSettings({
        addressColumnIds: [STREET_COLUMN.id, CITY_COLUMN.id],
      }),
      isDiscarding: true,
    },
    {
      change: "the order of the address columns",
      saved: makeSavedSettings({
        addressColumnIds: [
          CITY_COLUMN.id,
          DISTRICT_COLUMN.id,
          STREET_COLUMN.id,
        ],
      }),
      isDiscarding: true,
    },
    {
      change: "the language",
      saved: makeSavedSettings({ language: "es" }),
      isDiscarding: false,
    },
    { change: "the removal", saved: null, isDiscarding: false },
  ])(
    "asks for a new agreement after $change",
    async ({ saved, isDiscarding }) => {
      const server: TestServer = { saved: makeSavedSettings(), isDown: false };
      const services = _createWindowServices({ server });
      await _openAgreement(services);
      server.saved = saved;

      _pressAgree();

      await _waitForNewAgreement();
      expect(services.saveSettings).not.toHaveBeenCalled();
      expect(screen.queryAllByRole("heading", DISCARD_WARNING)).toHaveLength(
        isDiscarding ? 1 : 0,
      );

      await agreeAndWaitForPreview();

      expect(services.saveSettings).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    { saved: makeSavedSettings(), as: "the same", isDiscarding: false },
    {
      saved: makeSavedSettings({ countryCode: "cl" }),
      as: "other",
      isDiscarding: true,
    },
  ])(
    "asks for a new agreement once $as settings appeared",
    async ({ saved, isDiscarding }) => {
      const server: TestServer = { saved: null, isDown: false };
      const services = _createWindowServices({ server });
      renderFlow({ services });
      await goToAgreement();
      server.saved = saved;

      _pressAgree();

      await _waitForNewAgreement();
      expect(services.saveSettings).not.toHaveBeenCalled();
      expect(screen.queryAllByRole("heading", DISCARD_WARNING)).toHaveLength(
        isDiscarding ? 1 : 0,
      );

      await agreeAndWaitForPreview();

      expect(services.saveSettings).toHaveBeenCalledTimes(1);
    },
  );

  it("saves at once when only the save time changed, and starts with its own save", async () => {
    const server: TestServer = { saved: makeSavedSettings(), isDown: false };
    const services = _createWindowServices({ server });
    await _openAgreement(services);
    server.saved = makeSavedSettings({ updatedAt: SAVED_LATER });

    await agreeAndWaitForPreview();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Find locations" }),
    );

    await waitFor(() => {
      expect(services.startRun).toHaveBeenCalledTimes(1);
    });
    expect(services.saveSettings).toHaveBeenCalledTimes(1);
    const ownSave: SavedAddressSettings = await vi.mocked(services.saveSettings)
      .mock.results[0]!.value;
    expect(services.startRun).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedBinding: createExpectedGeocodeBinding(ownSave),
      }),
    );
  });
});

describe("when the saved settings cannot be checked", () => {
  it("says nothing was saved, and saves on the next press that can check", async () => {
    const server: TestServer = { saved: makeSavedSettings(), isDown: false };
    const services = _createWindowServices({ server });
    await _openAgreement(services);
    server.isDown = true;

    _pressAgree();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Your address settings were not saved");
    expect(alert).toHaveTextContent("Check your internet connection");
    expect(services.saveSettings).not.toHaveBeenCalled();
    server.isDown = false;

    await agreeAndWaitForPreview();

    expect(services.saveSettings).toHaveBeenCalledTimes(1);
  });

  it("needs no extra agreement after a save that went through unanswered", async () => {
    const server: TestServer = { saved: null, isDown: false };
    const services = _createWindowServices({ server });
    const save = vi.mocked(services.saveSettings).getMockImplementation()!;
    vi.mocked(services.saveSettings).mockImplementationOnce(async (draft) => {
      await save(draft);
      throw new Error("Made-up lost answer");
    });
    renderFlow({ services });
    await goToAgreement();
    _pressAgree();
    await screen.findByText(/could not confirm that your address settings/);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Agree and preview" }),
      ).toBeEnabled();
    });

    await agreeAndWaitForPreview();

    expect(services.saveSettings).toHaveBeenCalledTimes(2);
  });
});

describe("leaving while the saved settings are checked", () => {
  it.each([
    { way: "goes back", leave: () => {} },
    {
      way: "goes back and chooses another country",
      leave: async () => {
        await screen.findByRole("heading", {
          name: "Which columns hold the address?",
        });
        pickMantineSelectOption("Country", "Chile");
        fireEvent.click(screen.getByRole("button", { name: "Next" }));
        await screen.findByRole("row", { name: "Rows 4" });
      },
    },
  ])("saves nothing when the person $way", async ({ leave }) => {
    const read = Promise.withResolvers<SavedAddressSettings | undefined>();
    const services = _createWindowServices({
      server: { saved: makeSavedSettings(), isDown: false },
      overrides: {
        readSavedSettings: vi.fn(() => {
          return read.promise;
        }),
      },
    });
    await _openAgreement(services);
    _pressAgree();
    expect(services.readSavedSettings).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await leave();
    await act(async () => {
      read.resolve(makeSavedSettings());
    });

    expect(services.saveSettings).not.toHaveBeenCalled();
  });
});
