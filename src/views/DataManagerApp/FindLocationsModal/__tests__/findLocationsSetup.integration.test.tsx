import { prop } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { fireEvent, screen, waitFor } from "@/test-utils";
import {
  LATITUDE_COLUMN,
  LOCATION_MATCH_COLUMN,
  LONGITUDE_COLUMN,
  makeAddressColumn,
  makeSavedSettings,
  TEST_COLUMNS,
  TEST_DATASET_ID,
  TEST_USER_ID,
  TEST_WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  agreeAndWaitForPreview,
  findChosenColumnNames,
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

const UNREADABLE = { name: "This dataset could not be read" } as const;
const ADDRESS_PAGE = { name: "Which columns hold the address?" } as const;

/** What the server holds, and whether it answers. Tests change it. */
type TestServer = {
  saved: SavedAddressSettings | null;
  columns: typeof TEST_COLUMNS;
  isDown: boolean;
};

function _assertServerIsUp(server: TestServer): void {
  if (server.isDown) {
    throw new Error("Made-up outage");
  }
}

/** Services that read `server`, with the refresh the app runs after a save. */
function _createServerServices({
  server,
  overrides = {},
}: {
  server: TestServer;
  overrides?: Partial<FindLocationsServices>;
}): FindLocationsServices {
  const savedQuery = makeSettingsQueryFromServer(async () => {
    _assertServerIsUp(server);
    return server.saved;
  });
  return createFakeServices({
    getSavedSettingsQuery: () => {
      return savedQuery;
    },
    getDatasetColumns: async () => {
      _assertServerIsUp(server);
      return server.columns;
    },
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

describe("what the pages start from", () => {
  it("shows no page while the saved settings are unknown", async () => {
    const services = createFakeServices({
      getSavedSettingsQuery: () => {
        return makeSettingsQueryFromServer(() => {
          return new Promise<never>(() => {});
        });
      },
    });
    renderFlow({ services });
    await waitFor(() => {
      expect(services.getDatasetColumns).toHaveBeenCalled();
    });

    expect(screen.getByLabelText("Loading")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Next" }),
    ).not.toBeInTheDocument();
  });

  it("offers to read the dataset again after a failed read", async () => {
    const server = { saved: null, columns: TEST_COLUMNS, isDown: true };
    renderFlow({ services: _createServerServices({ server }) });
    await screen.findByRole("heading", UNREADABLE);
    server.isDown = false;

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("heading", ADDRESS_PAGE),
    ).toBeInTheDocument();
  });
});

describe("when the window is opened again", () => {
  it("shows no page over old columns while the column read fails", async () => {
    let isColumnReadDown = true;
    const services = _createServerServices({
      server: { saved: null, columns: TEST_COLUMNS, isDown: false },
      overrides: {
        getDatasetColumns: async () => {
          if (isColumnReadDown) {
            throw new Error("Made-up outage");
          }
          return TEST_COLUMNS;
        },
      },
    });
    TEST_QUERY_CLIENT.setQueryData(
      [
        ...DatasetColumnClient.QueryKeys.getAll(),
        { datasetId: TEST_DATASET_ID, view: "findLocations" },
      ],
      [...TEST_COLUMNS, makeAddressColumn({ name: "postcode", columnIdx: 4 })],
    );
    renderFlow({ services });
    await screen.findByRole("heading", UNREADABLE);
    // The settings read succeeds after the column read already failed.
    await waitFor(() => {
      expect(TEST_QUERY_CLIENT.isFetching()).toBe(0);
    });
    // A mounted page hides behind the same callout, under the stepper.
    expect(screen.queryByText("Check and agree")).not.toBeInTheDocument();
    isColumnReadDown = false;

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("heading", ADDRESS_PAGE),
    ).toBeInTheDocument();
  });
});

describe("after the dataset changed under the open window", () => {
  it("offers the columns as they are after the save", async () => {
    const server: TestServer = {
      saved: null,
      columns: TEST_COLUMNS,
      isDown: false,
    };
    const services = _createServerServices({
      server,
      overrides: {
        saveSettings: async (draft) => {
          server.saved = makeSavedSettings({
            ...draft,
            addressColumnIds: [...draft.addressColumnIds],
          });
          server.columns = [
            ...TEST_COLUMNS,
            LATITUDE_COLUMN,
            LONGITUDE_COLUMN,
            LOCATION_MATCH_COLUMN,
            makeAddressColumn({ name: "postcode", columnIdx: 7 }),
          ];
          return server.saved;
        },
      },
    });
    renderFlow({ services });
    await goToAgreement();
    await agreeAndWaitForPreview();

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.click(
      await screen.findByRole("combobox", { name: "Add a column" }),
    );

    const options = await screen.findAllByRole("option", { hidden: true });
    const names = options.map(prop("textContent"));
    expect(names).toEqual(expect.arrayContaining(["site", "postcode"]));
    expect(names).not.toContain("latitude");
    expect(names).not.toContain("location_match");
  });

  it("lets nobody agree over settings that could not be read again", async () => {
    const server = { saved: null, columns: TEST_COLUMNS, isDown: false };
    const services = _createServerServices({
      server,
      overrides: {
        saveSettings: async () => {
          server.isDown = true;
          throw new Error("Made-up unanswered save");
        },
      },
    });
    renderFlow({ services });
    await goToAgreement();

    fireEvent.click(screen.getByRole("button", { name: "Agree and preview" }));

    await screen.findByRole("heading", {
      name: "The addresses could not be counted",
    });
    expect(
      screen.getByRole("button", { name: "Agree and preview" }),
    ).toBeDisabled();
  });

  it("keeps the choice while settings that failed to load are read again", async () => {
    const server = { saved: null, columns: TEST_COLUMNS, isDown: false };
    const services = _createServerServices({
      server,
      overrides: {
        saveSettings: async () => {
          server.isDown = true;
          throw new Error("Made-up unanswered save");
        },
      },
    });
    renderFlow({ services });
    await goToAgreement();
    fireEvent.click(screen.getByRole("button", { name: "Agree and preview" }));
    await screen.findByRole("heading", {
      name: "The addresses could not be counted",
    });
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await screen.findByRole("heading", UNREADABLE);
    server.isDown = false;

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    await screen.findByRole("heading", ADDRESS_PAGE);
    expect(await findChosenColumnNames()).toEqual([
      "street",
      "district",
      "city",
    ]);
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });
});
