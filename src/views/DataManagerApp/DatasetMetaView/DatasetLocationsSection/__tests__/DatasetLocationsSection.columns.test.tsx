import { where } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDeferred } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  ALL_COLUMNS,
  COLUMNS_KEY,
  DATASET_ID,
  DISTRICT_COLUMN,
  makeCollected,
  mocks,
  OUTPUT_COLUMNS,
  settle,
  STREET_COLUMN,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import { createGeocodingBindingFixture } from "@/test-utils/createGeocodingBindingFixture";
import {
  expectNoSection,
  FIND_BUTTON,
  makeRows,
  renderKnownSection,
  renderSection,
  REVIEW_BUTTON,
  sectionMocks,
  setUpSectionTest,
  SETTINGS_BUTTON,
  settleModalImport,
  tearDownSectionTest,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/__tests__/DatasetLocationsSection.fixtures";
import { invalidateDatasetRowQueries } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

const TWO_MISSING =
  "2 address columns used to find locations are no longer in this dataset.";
const ONE_MISSING =
  "1 address column used to find locations is no longer in this dataset.";
const REVIEW_ACTION = <button type="button">Review locations</button>;

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpSectionTest();
});

afterEach(tearDownSectionTest);

/** Reads the settings again, as saving them in this tab does. */
async function _readSettingsAgain(): Promise<void> {
  const { queryKey } = CatalogReads.getGeocodingBindingQuery(DATASET_ID);
  await act(async () => {
    await harness.queryClient.invalidateQueries({ queryKey });
  });
}

describe("DatasetLocationsSection when address columns are gone", () => {
  it("says how many, and keeps the counts but offers no new addresses", async () => {
    mocks.getColumns.mockResolvedValue(OUTPUT_COLUMNS);

    renderSection({ reviewAction: REVIEW_ACTION });
    await screen.findByText("3 addresses");
    await settle();

    expect(screen.getByText(TWO_MISSING)).toBeInTheDocument();
    expect(screen.queryByRole("button", FIND_BUTTON)).not.toBeInTheDocument();
    expect(screen.getByRole("button", REVIEW_BUTTON)).toBeInTheDocument();
    expect(mocks.collectAddressChains).not.toHaveBeenCalled();
  });

  it("offers the repair, and no count or review, when the results cannot be read", async () => {
    mocks.getColumns.mockResolvedValue([STREET_COLUMN, ...OUTPUT_COLUMNS]);
    harness.getFoundMock.mockRejectedValue(new Error("unavailable"));

    const { shownTexts } = renderSection({ reviewAction: REVIEW_ACTION });
    expect(await screen.findByText(ONE_MISSING)).toBeInTheDocument();
    await settle();

    expect(shownTexts.join("\n")).not.toMatch(/\d address(es)?$/m);
    expect(
      screen.queryByText("No locations found yet."),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", REVIEW_BUTTON)).not.toBeInTheDocument();
    expect(mocks.collectAddressChains).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", SETTINGS_BUTTON));
    await settleModalImport();
    expect(sectionMocks.openModal).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ initialStep: "setup" }),
    );
  });

  it("explains offline why the repair is blocked", async () => {
    mocks.getColumns.mockResolvedValue([STREET_COLUMN, ...OUTPUT_COLUMNS]);
    harness.getFoundMock.mockRejectedValue(new Error("unavailable"));
    sectionMocks.isOnline = false;

    renderSection();
    await screen.findByText(ONE_MISSING);
    fireEvent.click(screen.getByRole("button", SETTINGS_BUTTON));
    await settleModalImport();

    expect(
      screen.getByText("Finding locations needs an internet connection."),
    ).toBeInTheDocument();
    expect(sectionMocks.openModal).not.toHaveBeenCalled();
  });

  it("warns as soon as a refresh removed one", async () => {
    await renderKnownSection();
    mocks.getColumns.mockResolvedValue([STREET_COLUMN, ...OUTPUT_COLUMNS]);
    const countedBefore = mocks.collectAddressChains.mock.calls.length;

    await act(async () => {
      await harness.queryClient.invalidateQueries({ queryKey: COLUMNS_KEY });
    });
    await settle();
    await act(async () => {
      await invalidateDatasetRowQueries(harness.queryClient);
    });

    expect(await screen.findByText(ONE_MISSING)).toBeInTheDocument();
    expect(screen.queryByText("37 addresses are not located yet")).toBeNull();
    expect(screen.queryByText(/^District$/)).not.toBeInTheDocument();
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(countedBefore);
  });
});

describe("DatasetLocationsSection while the columns are not known", () => {
  it("calls none of them gone before they are read", async () => {
    const columns = createDeferred<unknown[]>();
    mocks.getColumns.mockReturnValue(columns.promise);

    const { shownTexts } = renderSection();
    await screen.findByLabelText("Loading");
    await settle();
    columns.resolve(ALL_COLUMNS);
    await screen.findByText("3 addresses");

    expect(shownTexts.join("")).not.toContain("no longer in this dataset");
  });

  it("calls none of them gone when they cannot be read", async () => {
    mocks.getColumns.mockRejectedValue(new Error("unavailable"));

    const { shownTexts } = renderSection();
    await screen.findByRole("button", { name: "Try again" });
    await settle();

    expect(shownTexts.join("")).not.toContain("no longer in this dataset");
  });

  it("calls none of them gone from a list older than the settings", async () => {
    harness.queryClient.setQueryData(
      [
        ...COLUMNS_KEY,
        "getAll",
        where("dataset_id", "in", [DATASET_ID]),
      ],
      [STREET_COLUMN],
    );

    const { shownTexts } = renderSection();
    await screen.findByText("3 addresses");

    expect(shownTexts.join("")).not.toContain("no longer in this dataset");
  });
});

describe("DatasetLocationsSection after the columns or settings changed", () => {
  it("shows a renamed column's new name, and still reads it by its old one", async () => {
    await renderKnownSection();
    mocks.getColumns.mockResolvedValue([
      DISTRICT_COLUMN,
      { ...STREET_COLUMN, name: "Home address" },
      ...OUTPUT_COLUMNS,
    ]);

    await act(async () => {
      await harness.queryClient.invalidateQueries({ queryKey: COLUMNS_KEY });
    });

    expect(
      await screen.findByText("Home address and District"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/no longer in this/)).not.toBeInTheDocument();
    expect(mocks.collectAddressChains).toHaveBeenLastCalledWith(
      expect.objectContaining({
        addressColumnOriginalNames: ["street_address", "district"],
      }),
    );
  });

  it("drops the results of settings replaced by ones with the same names", async () => {
    const newMatchColumnId = "8f900112-2334-4e5f-9a6b-7c8d9e0f1a2b";
    const { shownTexts } = await renderKnownSection();
    const newFound = createDeferred<GeocodedAddress.T[]>();
    harness.getFoundMock.mockReturnValue(newFound.promise);
    harness.getBindingMock.mockResolvedValue(
      createGeocodingBindingFixture({ match_column_id: newMatchColumnId }),
    );
    mocks.getColumns.mockResolvedValue(
      ALL_COLUMNS.map((column) => {
        return column.name === "Location match"
          ? { ...column, id: newMatchColumnId }
          : column;
      }),
    );
    mocks.collectAddressChains.mockResolvedValue(makeCollected(5));

    await _readSettingsAgain();
    await settle();
    expect(screen.getByLabelText("Loading")).toBeInTheDocument();
    expect(screen.queryByRole("button", REVIEW_BUTTON)).not.toBeInTheDocument();
    shownTexts.length = 0;
    newFound.resolve(makeRows({ found: 1 }));

    expect(await screen.findByText("1 address")).toBeInTheDocument();
    expect(
      await screen.findByText("5 addresses are not located yet"),
    ).toBeInTheDocument();
    expect(shownTexts.join("")).not.toContain("3 addresses");
  });

  it("reads the results again when a routine reread brings other settings", async () => {
    const { shownTexts } = await renderKnownSection();
    harness.getBindingMock.mockResolvedValue(
      createGeocodingBindingFixture({ country_code: "ec" }),
    );
    harness.getFoundMock.mockResolvedValue(makeRows({ found: 1 }));

    const { queryKey } = CatalogReads.getGeocodingBindingQuery(DATASET_ID);
    await act(async () => {
      await harness.queryClient.refetchQueries({ queryKey });
    });

    expect(await screen.findByText("Ecuador")).toBeInTheDocument();
    expect(screen.getByText("1 address")).toBeInTheDocument();
    expect(shownTexts.join("")).not.toContain("could not be read");
  });

  it("goes away once the settings are gone with a removed location column", async () => {
    await renderKnownSection();
    harness.getBindingMock.mockResolvedValue(undefined);

    await _readSettingsAgain();

    await waitFor(expectNoSection);
  });

  it("replaces the old counts when a refresh finds no locations", async () => {
    await renderKnownSection();
    harness.getFoundMock.mockResolvedValue([]);

    const { queryKey } = CatalogReads.getFoundLocationsQuery(DATASET_ID);
    await act(async () => {
      await harness.queryClient.invalidateQueries({ queryKey });
    });

    expect(
      await screen.findByText("No locations found yet."),
    ).toBeInTheDocument();
    expect(screen.queryByText("3 addresses")).not.toBeInTheDocument();
  });

  it("withdraws the old counts when reading them again fails", async () => {
    await renderKnownSection();
    harness.getFoundMock.mockRejectedValue(
      new Error("Made-up failure on the second page"),
    );

    const { queryKey } = CatalogReads.getFoundLocationsQuery(DATASET_ID);
    await act(async () => {
      await harness.queryClient.invalidateQueries({ queryKey });
    });

    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("3 addresses")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", FIND_BUTTON)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", REVIEW_BUTTON)).not.toBeInTheDocument();
  });

  it("shows no counts when one address came back with two IDs", async () => {
    const [found] = makeRows({ found: 1 });
    const [, other] = makeRows({ found: 2 });
    await renderKnownSection();
    harness.getFoundMock.mockResolvedValue([
      found!,
      { ...other!, addressKey: found!.addressKey },
    ]);

    const { queryKey } = CatalogReads.getFoundLocationsQuery(DATASET_ID);
    await act(async () => {
      await harness.queryClient.invalidateQueries({ queryKey });
    });

    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/\d address(es)?$/)).not.toBeInTheDocument();
  });

  it("offers the addresses a source refresh brought in", async () => {
    await renderKnownSection();
    mocks.collectAddressChains.mockResolvedValue(makeCollected(38));

    await act(async () => {
      await invalidateDatasetRowQueries(harness.queryClient);
    });

    expect(
      await screen.findByText("38 addresses are not located yet"),
    ).toBeInTheDocument();
    expect(sectionMocks.openModal).not.toHaveBeenCalled();
  });
});
