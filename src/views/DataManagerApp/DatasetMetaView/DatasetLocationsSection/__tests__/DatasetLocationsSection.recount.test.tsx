/** What the section offers once a dataset's found locations change. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  collectFromFoundLocations,
  DATASET_ID,
  mocks,
  settle,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { act, screen, waitFor } from "@/test-utils";
import {
  makeRows,
  renderSection,
  setUpSectionTest,
  tearDownSectionTest,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/__tests__/DatasetLocationsSection.fixtures";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

const OLD_PROMPT = "37 addresses are not located yet";

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpSectionTest();
  harness.getFoundMock.mockResolvedValue(makeRows({ found: 3 }));
  mocks.collectAddressChains.mockImplementation(async () => {
    return await collectFromFoundLocations();
  });
});

afterEach(async () => {
  await tearDownSectionTest();
  vi.restoreAllMocks();
});

/** Shows the section until it offers the 37 addresses of 40 not yet found. */
async function _renderOffered(): Promise<string[]> {
  const { shownTexts } = renderSection();
  await screen.findByRole("button", { name: "Find 37 new locations" });
  await settle();
  expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
  shownTexts.length = 0;
  return shownTexts;
}

/** Reads the found locations again, as another view of the dataset does. */
async function _readFoundAgain(found: number): Promise<void> {
  harness.getFoundMock.mockResolvedValue(makeRows({ found }));
  await act(async () => {
    await harness.queryClient.refetchQueries({
      queryKey: CatalogReads.getFoundLocationsQuery(DATASET_ID).queryKey,
    });
  });
  await settle();
}

describe("the new-address prompt after the found locations change", () => {
  it("goes away once every address is found, never beside the new total", async () => {
    const shownTexts = await _renderOffered();

    await _readFoundAgain(40);

    expect(screen.getByText("40 addresses")).toBeInTheDocument();
    expect(screen.queryByText(/not located yet/)).not.toBeInTheDocument();
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
    expect(
      shownTexts.filter((text) => {
        return text.includes("40 addresses") && text.includes(OLD_PROMPT);
      }),
    ).toEqual([]);
  });

  it("offers the new number when fewer addresses are found", async () => {
    const shownTexts = await _renderOffered();

    await _readFoundAgain(1);

    await waitFor(() => {
      expect(
        screen.getByText("39 addresses are not located yet"),
      ).toBeInTheDocument();
    });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
    expect(
      shownTexts.filter((text) => {
        return /(?<!\d)1 address(?!es)/.test(text) && text.includes(OLD_PROMPT);
      }),
    ).toEqual([]);
  });

  it("stays as it is when the same locations are read again", async () => {
    const shownTexts = await _renderOffered();

    await _readFoundAgain(3);

    expect(screen.getByText(OLD_PROMPT)).toBeInTheDocument();
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
    expect(shownTexts).toEqual([]);
  });
});
