import { onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDeferred } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import {
  mocks,
  settle,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { fireEvent, screen, waitFor, within } from "@/test-utils";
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
  tearDownSectionTest,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/__tests__/DatasetLocationsSection.fixtures";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

const UNAVAILABLE = {
  name: "The locations of this dataset could not be read",
} as const;
const REVIEW_ACTION = <button type="button">Review locations</button>;

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpSectionTest();
});

afterEach(tearDownSectionTest);

function _expectNothingToAct(): void {
  expect(screen.queryByText(/address(es)?$/)).not.toBeInTheDocument();
  expect(screen.queryByText("No locations found yet.")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", FIND_BUTTON)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", SETTINGS_BUTTON)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", REVIEW_BUTTON)).not.toBeInTheDocument();
}

describe("DatasetLocationsSection while reading", () => {
  it("appears once the dataset is known to be set up", async () => {
    const settings = createDeferred<DatasetGeocodingBinding.T>();
    harness.getBindingMock.mockReturnValueOnce(settings.promise);
    renderSection();
    await settle();
    expectNoSection();

    settings.resolve(createGeocodingBindingFixture());

    expect(await screen.findByText("3 addresses")).toBeInTheDocument();
    const counts = screen.getByRole("list", { name: "Match quality" });
    expect(
      within(counts)
        .getAllByRole("listitem")
        .map(({ textContent }) => {
          return textContent;
        }),
    ).toEqual(["Street 2", "Not found 1"]);
    expect(
      screen.getByText("Street address and District"),
    ).toBeInTheDocument();
    expect(screen.getByText("Peru")).toBeInTheDocument();
  });

  it("stays away from a dataset that was never set up", async () => {
    harness.getBindingMock.mockResolvedValue(undefined);

    const { shownTexts } = renderSection({ reviewAction: REVIEW_ACTION });
    await settle();

    expectNoSection();
    expect(shownTexts.join("")).toBe("");
    expect(harness.getFoundMock).not.toHaveBeenCalled();
    expect(sectionMocks.getMembers).not.toHaveBeenCalled();
  });

  it("shows no count and no action while the found locations are read", async () => {
    const found = createDeferred<GeocodedAddress.T[]>();
    harness.getFoundMock.mockReturnValueOnce(found.promise);
    renderSection({ reviewAction: REVIEW_ACTION });

    expect(await screen.findByLabelText("Loading")).toBeInTheDocument();
    _expectNothingToAct();

    found.resolve(makeRows({ found: 2, notFound: 1 }));
    expect(await screen.findByText("3 addresses")).toBeInTheDocument();
    expect(screen.getByRole("button", REVIEW_BUTTON)).toBeInTheDocument();
  });

  it("says that nothing was found yet, and still offers the addresses", async () => {
    harness.getFoundMock.mockResolvedValue([]);

    renderSection();

    expect(
      await screen.findByText("No locations found yet."),
    ).toBeInTheDocument();
    expect(await screen.findByRole("button", FIND_BUTTON)).toBeInTheDocument();
  });
});

describe("DatasetLocationsSection when a read fails", () => {
  it.each([
    {
      what: "settings",
      fail: () => {
        harness.getBindingMock.mockRejectedValueOnce(new Error("unavailable"));
      },
    },
    {
      what: "found locations",
      fail: () => {
        harness.getFoundMock.mockRejectedValueOnce(new Error("unavailable"));
      },
    },
    {
      what: "columns",
      // The list is asked for once more when the settings are verified.
      fail: () => {
        mocks.getColumns
          .mockRejectedValueOnce(new Error("unavailable"))
          .mockRejectedValueOnce(new Error("unavailable"));
      },
    },
  ])(
    "reads the $what again on request, and claims nothing before",
    async ({ fail }) => {
      fail();
      renderSection({ reviewAction: REVIEW_ACTION });
      await screen.findByRole("heading", UNAVAILABLE);
      _expectNothingToAct();

      fireEvent.click(screen.getByRole("button", { name: "Try again" }));

      expect(await screen.findByText("3 addresses")).toBeInTheDocument();
      expect(
        screen.queryByRole("heading", UNAVAILABLE),
      ).not.toBeInTheDocument();
    },
  );

  it("shows nothing to someone who may not read the dataset, and asks once", async () => {
    harness.getDatasetByIdMock.mockResolvedValue(undefined);

    renderSection({ reviewAction: REVIEW_ACTION });
    await settle();
    const askedCount = harness.getDatasetByIdMock.mock.calls.length;
    await settle();

    expectNoSection();
    expect(askedCount).toBeLessThanOrEqual(2);
    expect(harness.getDatasetByIdMock).toHaveBeenCalledTimes(askedCount);
    expect(harness.getBindingMock).not.toHaveBeenCalled();
  });

  it("shows nothing after opening offline with nothing read before", async () => {
    harness.queryClient.setDefaultOptions({
      queries: { retry: false, networkMode: "online" },
    });
    onlineManager.setOnline(false);
    sectionMocks.isOnline = false;

    renderSection({ reviewAction: REVIEW_ACTION });
    await settle();

    expectNoSection();
    expect(harness.getBindingMock).not.toHaveBeenCalled();
  });

  it("offers no new addresses, and no repair, when they cannot be counted", async () => {
    mocks.collectAddressChains.mockRejectedValue(
      new Error("Made-up missing header"),
    );

    renderSection();
    await screen.findByText("3 addresses");
    await waitFor(() => {
      expect(mocks.collectAddressChains).toHaveBeenCalled();
    });
    await settle();

    expect(screen.queryByText(/not located yet/)).not.toBeInTheDocument();
    expect(screen.queryByText(/no longer in this/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", SETTINGS_BUTTON)).toBeInTheDocument();
  });
});

describe("who set up the locations", () => {
  it("is named from the workspace's members", async () => {
    await renderKnownSection();

    expect(screen.getByText("Sam Rivera on Dec 20, 2026")).toBeInTheDocument();
  });

  it.each([
    {
      why: "the members cannot be read",
      answer: () => {
        sectionMocks.getMembers.mockRejectedValue(new Error("denied"));
      },
    },
    {
      why: "that person left the workspace",
      answer: () => {
        sectionMocks.getMembers.mockResolvedValue([]);
      },
    },
  ])("keeps only its date when $why", async ({ answer }) => {
    answer();
    renderSection();
    await screen.findByText("3 addresses");
    await settle();

    expect(screen.getByText("Dec 20, 2026")).toBeInTheDocument();
  });
});
