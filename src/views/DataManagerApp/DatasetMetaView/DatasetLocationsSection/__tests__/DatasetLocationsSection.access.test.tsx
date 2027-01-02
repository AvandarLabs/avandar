import { onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOCATED_USER_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createDeferred,
  makeCatalogTestDataset,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import {
  ACCESS_ENDINGS,
  ALL_COLUMNS,
  DATASET_ID,
  makeCollected,
  mocks,
  OTHER_DATASET_ID,
  OTHER_WORKSPACE_ID,
  settle,
  WORKSPACE_ID,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { act, screen } from "@/test-utils";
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
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { User } from "$/models/User/User";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import type { CollectAddressChainsResult } from "@/clients/qetl/QueryMediator/QueryMediator.types";

const OTHER_USER_ID = "00000000-0000-4000-8000-000000000002" as User.Id;
/** What only the answers read before a change say. */
const OLD_ANSWERS = /3 addresses|37 addresses|Peru|Sam Rivera/;

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpSectionTest();
});

afterEach(async () => {
  await tearDownSectionTest();
  vi.restoreAllMocks();
});

/** Makes the server answer with one location, in Ecuador, and 5 missing. */
function _changeServerAnswers(): void {
  harness.getBindingMock.mockResolvedValue(
    createGeocodingBindingFixture({
      country_code: "ec",
      consented_by: OTHER_USER_ID,
    }),
  );
  harness.getFoundMock.mockResolvedValue(makeRows({ found: 1 }));
  mocks.collectAddressChains.mockResolvedValue(makeCollected(5));
}

async function _findChangedSection(): Promise<void> {
  expect(
    await screen.findByText("5 addresses are not located yet"),
  ).toBeInTheDocument();
  expect(screen.getByText("1 address")).toBeInTheDocument();
  expect(screen.getByText("Ecuador")).toBeInTheDocument();
}

describe("DatasetLocationsSection while open across access changes", () => {
  it.each(ACCESS_ENDINGS)(
    "goes away at once, with its review action, when %s",
    async (_change, endAccess) => {
      const { shownTexts } = await renderKnownSection();
      harness.getDatasetByIdMock.mockResolvedValue(undefined);

      act(endAccess);

      expectNoSection();
      await settle();
      expectNoSection();
      expect(shownTexts.join("")).toBe("");
    },
  );

  it("shows nothing of one workspace in another", async () => {
    const { shownTexts, showDataset } = await renderKnownSection();

    mocks.workspaceId = OTHER_WORKSPACE_ID;
    showDataset(DATASET_ID);

    expectNoSection();
    await settle();
    expect(shownTexts.join("")).not.toMatch(OLD_ANSWERS);
  });

  it.each([
    [
      "the same person signs in again",
      [
        () => {
          LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
        },
      ],
    ],
    [
      "another person signs in",
      [
        () => {
          LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID);
        },
      ],
    ],
    [
      "the person signs out and back in",
      [
        () => {
          LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
        },
        () => {
          LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
        },
      ],
    ],
    [
      "lost access comes back",
      [
        () => {
          LocationReadScope.revoke(DATASET_ID);
        },
        () => {
          LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID);
        },
      ],
    ],
  ])("shows only newly read answers after %s", async (_change, changes) => {
    const { shownTexts } = await renderKnownSection();
    harness.assertMembershipMock.mockImplementation(async () => {
      return LocationReadScope.getAuthenticatedUserId();
    });
    _changeServerAnswers();

    changes.forEach((change) => {
      act(change);
      expectNoSection();
    });

    await _findChangedSection();
    expect(shownTexts.join("")).not.toMatch(OLD_ANSWERS);
    expect(sectionMocks.openModal).not.toHaveBeenCalled();
  });

  it.each([
    { owner: "other settings", change: { bindingRevision: "other" } },
    { owner: "another workspace", change: { workspaceId: OTHER_WORKSPACE_ID } },
    { owner: "another dataset", change: { datasetId: OTHER_DATASET_ID } },
  ])("shows no results the cache read for $owner", async ({ change }) => {
    const { getProof } = LocationSnapshots;
    vi.spyOn(LocationSnapshots, "getProof").mockImplementation((query) => {
      const proof = getProof(query);
      return proof?.kind === "found" ? { ...proof, ...change } : proof;
    });

    const { shownTexts } = renderSection();
    await screen.findByRole("button", { name: "Try again" });

    expect(shownTexts.join("")).not.toMatch(OLD_ANSWERS);
  });

  it("reads everything again after a reconnect, and opens nothing", async () => {
    const { shownTexts } = await renderKnownSection();
    _changeServerAnswers();

    act(() => {
      LocationReadScope.onReconnect();
    });
    await settle();

    await _findChangedSection();
    expect(shownTexts.join("")).not.toMatch(OLD_ANSWERS);
    expect(sectionMocks.openModal).not.toHaveBeenCalled();
  });

  it("ignores answers asked for before a reconnect, even if they come last", async () => {
    const oldFound = createDeferred<GeocodedAddress.T[]>();
    const oldCount = createDeferred<CollectAddressChainsResult>();
    harness.getFoundMock.mockReturnValueOnce(oldFound.promise);
    mocks.collectAddressChains.mockReturnValueOnce(oldCount.promise);
    const { shownTexts } = renderSection();
    await screen.findByLabelText("Loading");
    await settle();
    expect(harness.getFoundMock).toHaveBeenCalledTimes(1);
    _changeServerAnswers();
    shownTexts.length = 0;

    act(() => {
      LocationReadScope.onReconnect();
    });
    await _findChangedSection();
    await act(async () => {
      oldFound.resolve(makeRows({ found: 2, notFound: 1 }));
      oldCount.resolve(makeCollected(37));
      await oldFound.promise;
    });
    await settle();

    await _findChangedSection();
    expect(shownTexts.join("")).not.toMatch(OLD_ANSWERS);
  });

  it("claims nothing when the desktop copy is refreshed but cannot be read", async () => {
    const { shownTexts } = await renderKnownSection();
    harness.getBindingMock.mockRejectedValue(new Error("unavailable"));

    act(() => {
      LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID, {
        mirrorRefreshed: true,
      });
    });

    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
    expect(shownTexts.join("")).not.toMatch(OLD_ANSWERS);
    expect(screen.queryByRole("button", REVIEW_BUTTON)).not.toBeInTheDocument();
    expect(sectionMocks.openModal).not.toHaveBeenCalled();
  });

  it("shows the dataset the page switched to, also after a reconnect", async () => {
    const { shownTexts, showDataset } = await renderKnownSection();
    harness.getDatasetByIdMock.mockImplementation(async ({ id }) => {
      return makeCatalogTestDataset({ id, workspaceId: WORKSPACE_ID });
    });
    harness.getBindingMock.mockResolvedValue(
      createGeocodingBindingFixture({
        dataset_id: OTHER_DATASET_ID,
        country_code: "ec",
        consented_by: OTHER_USER_ID,
      }),
    );
    harness.getFoundMock.mockResolvedValue(
      makeRows({ found: 1, datasetId: OTHER_DATASET_ID }),
    );
    mocks.getColumns.mockResolvedValue(
      ALL_COLUMNS.map((column) => {
        return { ...column, datasetId: OTHER_DATASET_ID };
      }),
    );
    mocks.collectAddressChains.mockResolvedValue(makeCollected(5));

    showDataset(OTHER_DATASET_ID);
    expectNoSection();
    await _findChangedSection();
    act(() => {
      LocationReadScope.onReconnect();
    });
    await settle();
    await _findChangedSection();

    expect(shownTexts.join("")).not.toMatch(OLD_ANSWERS);
  });
});

describe("DatasetLocationsSection offline", () => {
  it("keeps what it knew, with every action but the review blocked", async () => {
    const { showDataset } = await renderKnownSection();

    act(() => {
      onlineManager.setOnline(false);
    });
    sectionMocks.isOnline = false;
    showDataset(DATASET_ID);
    await settle();

    expect(screen.getByText("3 addresses")).toBeInTheDocument();
    expect(screen.getByText("Peru")).toBeInTheDocument();
    [FIND_BUTTON, SETTINGS_BUTTON].forEach((button) => {
      expect(screen.getByRole("button", button)).toHaveAttribute(
        "aria-disabled",
        "true",
      );
    });
    expect(
      screen.getByText("Finding locations needs an internet connection."),
    ).toBeInTheDocument();
  });

  it("keeps the review action in place when the connection is lost", async () => {
    const { showDataset } = await renderKnownSection();
    const review = screen.getByRole("button", REVIEW_BUTTON);

    sectionMocks.isOnline = false;
    showDataset(DATASET_ID);

    expect(screen.getByRole("button", REVIEW_BUTTON)).toBe(review);
  });

  it("claims nothing for settings whose results were never read", async () => {
    const found = CatalogReads.getFoundLocationsQuery(DATASET_ID);
    harness.queryClient.setQueryDefaults(found.queryKey, {
      networkMode: "online",
    });
    onlineManager.setOnline(false);
    sectionMocks.isOnline = false;

    renderSection();

    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("No locations found yet."),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", SETTINGS_BUTTON),
    ).not.toBeInTheDocument();
  });
});
