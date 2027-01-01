/**
 * What the settings and columns read again do to an agreement already made,
 * on the two pages that act on it. The two reads succeed or fail separately.
 */
import { noop } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import {
  makeSavedSettings,
  TEST_DATASET_ID,
  TEST_DRAFT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  agreeAndWaitForPreview,
  renderFlow,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.flow.fixtures";
import {
  makeSettingsQueryFromServer,
  resetFindLocationsTestState,
  TEST_QUERY_CLIENT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import { createFakeServices } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import { makeHeldSearches } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/__tests__/PreviewStep.fixtures";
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

/** What the server holds, and which reads it fails. Tests change it. */
type TestServer = {
  saved: SavedAddressSettings | null;
  failsSettings: boolean;
  failsColumns: boolean;
};

type ServerChange = (server: TestServer) => Promise<void>;

const fakes = createFakeServices();

/** Another editor saves Chile, later than every save before it. */
async function _saveElsewhere(server: TestServer): Promise<void> {
  server.saved = await fakes.saveSettings({
    datasetId: TEST_DATASET_ID,
    addressColumnIds: TEST_DRAFT.addressColumnIds,
    countryCode: "cl",
    language: "en",
  });
}

async function _removeElsewhere(server: TestServer): Promise<void> {
  server.saved = null;
}

const ENDINGS: ReadonlyArray<{ change: string; end: ServerChange }> = [
  { change: "changed", end: _saveElsewhere },
  { change: "removed", end: _removeElsewhere },
];

const HARMLESS_READS: ReadonlyArray<{ event: string; apply: ServerChange }> = [
  {
    event: "only the columns cannot be read",
    apply: async (server) => {
      server.failsColumns = true;
    },
  },
  {
    event: "changed settings cannot be read",
    apply: async (server) => {
      await _saveElsewhere(server);
      server.failsSettings = true;
    },
  },
  {
    event: "neither can be read after the settings were removed",
    apply: async (server) => {
      await _removeElsewhere(server);
      server.failsSettings = true;
      server.failsColumns = true;
    },
  },
  {
    event: "older settings are read",
    apply: async (server) => {
      server.saved = makeSavedSettings({
        updatedAt: "2026-12-20T09:00:00+00:00",
      });
    },
  },
];

function _press(name: string): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

function _getStartButton(): HTMLElement {
  return screen.getByRole("button", { name: "Find locations" });
}

/** Opens the agreement page in a window whose reads and saves use `server`. */
async function _openAgreement(
  overrides: Partial<FindLocationsServices> = {},
): Promise<{
  server: TestServer;
  services: FindLocationsServices;
  onClose: ReturnType<typeof renderFlow>["onClose"];
}> {
  const server: TestServer = {
    saved: makeSavedSettings(),
    failsSettings: false,
    failsColumns: false,
  };
  const savedQuery = makeSettingsQueryFromServer(async () => {
    if (server.failsSettings) {
      throw new Error("Made-up settings outage");
    }
    return server.saved;
  });
  const services = createFakeServices({
    getSavedSettingsQuery: () => {
      return savedQuery;
    },
    getDatasetColumns: async (options) => {
      if (server.failsColumns) {
        throw new Error("Made-up columns outage");
      }
      return await fakes.getDatasetColumns(options);
    },
    saveSettings: async (draft) => {
      server.saved = await fakes.saveSettings(draft);
      return server.saved;
    },
    refreshLocatedDataset: () => {
      return TEST_QUERY_CLIENT.invalidateQueries();
    },
    ...overrides,
  });
  const { onClose } = renderFlow({ services, initialStep: "confirm" });
  await screen.findByRole("row", { name: "Rows 4" });
  return { server, services, onClose };
}

/** Opens the preview with its searches still open. */
async function _openPreviewSearches() {
  const { getSignals, searchAddress } = makeHeldSearches();
  const { server } = await _openAgreement({ searchAddress });
  _press("Agree and preview");
  await vi.waitFor(() => {
    expect(getSignals()).toHaveLength(3);
  });
  return {
    server,
    countStoppedSearches: () => {
      return getSignals().filter((signal) => {
        return signal?.aborted;
      }).length;
    },
  };
}

async function _openRun() {
  const opened = await _openAgreement();
  await agreeAndWaitForPreview();
  _press("Next");
  expect(_getStartButton()).toBeEnabled();
  return opened;
}

/** Presses the start button and lets anything it sent settle. */
async function _pressStart(): Promise<void> {
  _press("Find locations");
  await act(async () => {});
}

/** Reads the settings and the columns again, until both reads are over. */
async function _readAgain(): Promise<void> {
  await act(async () => {
    await TEST_QUERY_CLIENT.invalidateQueries().catch(noop);
    // The query client tells the page about its reads in a later task.
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}

/** The heading of the notice that asks for a new agreement, if it shows. */
function _queryEndedNotice(): HTMLElement | null {
  return screen.queryByText("The address settings changed");
}

beforeEach(() => {
  vi.spyOn(Logger, "warn").mockImplementation(() => {});
});

afterEach(() => {
  resetFindLocationsTestState();
  vi.restoreAllMocks();
});

describe("settings that changed while the columns cannot be read", () => {
  it.each(ENDINGS)(
    "stop the preview's searches once they are read as $change",
    async ({ end }) => {
      const { countStoppedSearches, server } = await _openPreviewSearches();
      await end(server);
      server.failsColumns = true;

      await _readAgain();

      expect(countStoppedSearches()).toBe(3);
      expect(_queryEndedNotice()).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    },
  );

  it.each(ENDINGS)(
    "keep the run from starting, also after the columns are read again, once they are read as $change",
    async ({ end }) => {
      const { server, services } = await _openRun();
      await end(server);
      server.failsColumns = true;

      await _readAgain();

      expect(_queryEndedNotice()).toBeInTheDocument();
      expect(_getStartButton()).toBeDisabled();
      await _pressStart();
      server.failsColumns = false;
      await _readAgain();
      await _pressStart();
      expect(services.startRun).not.toHaveBeenCalled();
    },
  );
});

describe("reads that do not show a change of the settings", () => {
  it.each(HARMLESS_READS)(
    "leave the preview's searches open when $event",
    async ({ apply }) => {
      const { countStoppedSearches, server } = await _openPreviewSearches();
      await apply(server);

      await _readAgain();

      expect(countStoppedSearches()).toBe(0);
      expect(_queryEndedNotice()).not.toBeInTheDocument();
    },
  );

  it.each(HARMLESS_READS)(
    "let the run start once both reads work when $event",
    async ({ apply }) => {
      const { server, services } = await _openRun();
      const agreedSettings = server.saved;
      await apply(server);

      await _readAgain();

      expect(_queryEndedNotice()).not.toBeInTheDocument();
      expect(_getStartButton()).toBeEnabled();
      Object.assign(server, {
        saved: agreedSettings,
        failsSettings: false,
        failsColumns: false,
      });
      await _readAgain();
      await _pressStart();
      expect(services.startRun).toHaveBeenCalledTimes(1);
    },
  );
});

describe("an agreement that ended", () => {
  it.each([
    { columns: "can be read", failsColumns: false },
    { columns: "cannot be read", failsColumns: true },
  ])(
    "never enables the run again when removed settings return and the columns $columns",
    async ({ failsColumns }) => {
      const { server, services } = await _openRun();
      const agreedSettings = server.saved;
      await _removeElsewhere(server);
      server.failsColumns = failsColumns;
      await _readAgain();
      expect(_getStartButton()).toBeDisabled();
      // Enabling a button removes its attribute, even for a single render that
      // the page's final state no longer shows.
      const removeAttribute = vi.spyOn(_getStartButton(), "removeAttribute");

      server.saved = agreedSettings;
      server.failsColumns = false;
      await _readAgain();

      expect(removeAttribute).not.toHaveBeenCalledWith("disabled");
      expect(_queryEndedNotice()).toBeInTheDocument();
      await _pressStart();
      expect(services.startRun).not.toHaveBeenCalled();
    },
  );

  it("is replaced by a new one that starts one run and closes the window", async () => {
    const { onClose, server, services } = await _openRun();
    await _saveElsewhere(server);
    server.failsColumns = true;
    await _readAgain();
    expect(_getStartButton()).toBeDisabled();
    server.failsColumns = false;
    await _readAgain();

    _press("Back");
    _press("Back");
    _press("Next");
    await screen.findByRole("row", { name: "Rows 4" });
    await agreeAndWaitForPreview();
    _press("Next");
    await _pressStart();

    expect(services.startRun).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
