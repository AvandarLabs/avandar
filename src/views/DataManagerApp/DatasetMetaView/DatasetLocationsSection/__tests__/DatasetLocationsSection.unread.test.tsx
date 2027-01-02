/** What the section says when what it needs was not read. */
import { onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDeferred } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import {
  ALL_COLUMNS,
  COLUMNS_KEY,
  DATASET_ID,
  mocks,
  settle,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { act, fireEvent, screen } from "@/test-utils";
import { createGeocodingBindingFixture } from "@/test-utils/createGeocodingBindingFixture";
import {
  expectNoSection,
  renderKnownSection,
  renderSection,
  sectionMocks,
  setUpSectionTest,
  tearDownSectionTest,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/__tests__/DatasetLocationsSection.fixtures";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

const TRY_AGAIN = { name: "Try again" } as const;

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpSectionTest();
});

afterEach(async () => {
  await tearDownSectionTest();
  vi.restoreAllMocks();
});

/** Takes the device offline, where the app lets a read try once and fail. */
function _goOffline(): void {
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => {
    return sectionMocks.isOnline;
  });
  sectionMocks.isOnline = false;
  harness.queryClient.setDefaultOptions(AvaQueryClient.getDefaultOptions());
  const error = new TypeError("Failed to fetch");
  harness.assertMembershipMock.mockRejectedValue(error);
  harness.getBindingMock.mockRejectedValue(error);
}

/** Brings the connection back, as a server that answers again. */
function _goOnline(showAgain: () => void): void {
  sectionMocks.isOnline = true;
  harness.assertMembershipMock.mockImplementation(async () => {
    return LocationReadScope.getAuthenticatedUserId();
  });
  // The page can learn of the connection before anything is read again.
  showAgain();
  act(() => {
    LocationReadScope.onReconnect();
  });
}

async function _readSettingsAgain(): Promise<void> {
  const { queryKey } = CatalogReads.getGeocodingBindingQuery(DATASET_ID);
  await act(async () => {
    await harness.queryClient.invalidateQueries({ queryKey });
  });
  await settle();
}

/** Presses "Try again" as a person does, who focuses the button by it. */
function _pressTryAgain(): void {
  const button = screen.getByRole("button", TRY_AGAIN);
  button.focus();
  fireEvent.click(button);
}

describe("DatasetLocationsSection when its settings cannot be read offline", () => {
  it("stays away, since the dataset may have no locations", async () => {
    _goOffline();

    const { shownTexts } = renderSection();
    await settle();

    expect(harness.assertMembershipMock).toHaveBeenCalled();
    expectNoSection();
    expect(shownTexts.join("")).toBe("");
  });

  it("appears once the connection is back, without calling it a failure", async () => {
    _goOffline();
    const { shownTexts, showDataset } = renderSection();
    await settle();

    harness.getBindingMock.mockResolvedValue(createGeocodingBindingFixture());
    _goOnline(() => {
      showDataset(DATASET_ID);
    });

    expect(await screen.findByText("3 addresses")).toBeInTheDocument();
    expect(shownTexts.join("")).not.toContain("could not be read");
  });

  it("stays away once the connection shows there are no settings", async () => {
    _goOffline();
    const { shownTexts, showDataset } = renderSection();
    await settle();

    harness.getBindingMock.mockResolvedValue(undefined);
    _goOnline(() => {
      showDataset(DATASET_ID);
    });
    await settle();

    expectNoSection();
    expect(shownTexts.join("")).toBe("");
  });

  it("says so for a dataset whose settings it knew", async () => {
    await renderKnownSection();
    _goOffline();

    await _readSettingsAgain();

    expect(screen.getByRole("button", TRY_AGAIN)).toBeInTheDocument();
    expect(screen.queryByText("3 addresses")).not.toBeInTheDocument();
  });

  it("goes on saying so when they already could not be read online", async () => {
    harness.getBindingMock.mockRejectedValue(new Error("unavailable"));
    const { showDataset } = renderSection();
    await screen.findByRole("button", TRY_AGAIN);

    _goOffline();
    showDataset(DATASET_ID);
    _pressTryAgain();
    await settle();

    expect(screen.getByRole("button", TRY_AGAIN)).toBeInTheDocument();
  });
});

describe("DatasetLocationsSection while it tries again", () => {
  it("shows that it reads, and keeps the focus through the answer", async () => {
    harness.getBindingMock.mockRejectedValueOnce(new Error("unavailable"));
    renderSection();
    await screen.findByRole("button", TRY_AGAIN);
    const settings = createDeferred<DatasetGeocodingBinding.T>();
    harness.getBindingMock.mockReturnValueOnce(settings.promise);

    _pressTryAgain();
    await settle();

    expect(screen.getByLabelText("Loading")).toBeInTheDocument();
    expect(screen.queryByRole("button", TRY_AGAIN)).not.toBeInTheDocument();
    expect(screen.getByTestId("place")).toContainElement(
      document.activeElement as HTMLElement,
    );
    settings.resolve(createGeocodingBindingFixture());
    expect(await screen.findByText("3 addresses")).toBeInTheDocument();
    expect(screen.getByTestId("place")).toContainElement(
      document.activeElement as HTMLElement,
    );
  });

  it("goes away for good when the dataset was never set up", async () => {
    harness.getBindingMock.mockRejectedValueOnce(new Error("unavailable"));
    const { shownTexts } = renderSection();
    await screen.findByRole("button", TRY_AGAIN);
    harness.getBindingMock.mockResolvedValue(undefined);

    _pressTryAgain();
    await settle();
    expectNoSection();
    shownTexts.length = 0;
    const laterRead = createDeferred<undefined>();
    harness.getBindingMock.mockReturnValueOnce(laterRead.promise);
    act(() => {
      LocationReadScope.onReconnect();
    });
    await settle();
    expectNoSection();
    laterRead.resolve(undefined);
    await settle();

    expectNoSection();
    expect(shownTexts.join("")).toBe("");
  });

  it("takes the message away at once when access to the dataset ends", async () => {
    harness.getBindingMock.mockRejectedValue(new Error("unavailable"));
    renderSection();
    await screen.findByRole("button", TRY_AGAIN);
    harness.getDatasetByIdMock.mockResolvedValue(undefined);

    act(() => {
      LocationReadScope.revoke(DATASET_ID);
    });

    expectNoSection();
    await settle();
    expectNoSection();
  });

  it("goes away when access to the dataset ended meanwhile", async () => {
    harness.getBindingMock.mockRejectedValue(new Error("unavailable"));
    renderSection();
    await screen.findByRole("button", TRY_AGAIN);
    harness.getDatasetByIdMock.mockResolvedValue(undefined);

    _pressTryAgain();
    await settle();

    expectNoSection();
  });
});

describe("DatasetLocationsSection while the columns wait for a connection", () => {
  it("says they could not be read, and goes on once it is back", async () => {
    harness.queryClient.setQueryDefaults(COLUMNS_KEY, {
      retry: 1,
      retryDelay: 1,
    });
    mocks.getColumns.mockImplementationOnce(async () => {
      onlineManager.setOnline(false);
      throw new TypeError("Failed to fetch");
    });

    renderSection();

    expect(await screen.findByRole("button", TRY_AGAIN)).toBeInTheDocument();
    expect(screen.queryByLabelText("Loading")).not.toBeInTheDocument();
    mocks.getColumns.mockResolvedValue(ALL_COLUMNS);
    act(() => {
      onlineManager.setOnline(true);
    });
    expect(await screen.findByText("3 addresses")).toBeInTheDocument();
  });
});
