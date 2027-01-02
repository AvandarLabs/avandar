/** What the section keeps while what it shows is read again. */
import { where } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDeferred } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  ALL_COLUMNS,
  COLUMNS_KEY,
  DATASET_ID,
  mocks,
  settle,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { act, screen } from "@/test-utils";
import { createGeocodingBindingFixture } from "@/test-utils/createGeocodingBindingFixture";
import {
  makeRows,
  renderKnownSection,
  REVIEW_BUTTON,
  setUpSectionTest,
  tearDownSectionTest,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/__tests__/DatasetLocationsSection.fixtures";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

const SEVEN_MINUTES_MS = 7 * 60 * 1000;

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpSectionTest();
});

afterEach(tearDownSectionTest);

/** Checks that the counts show, with this very review button. */
function _expectSameSection(reviewButton: HTMLElement): void {
  expect(screen.getByRole("button", REVIEW_BUTTON)).toBe(reviewButton);
  expect(screen.getByText("3 addresses")).toBeInTheDocument();
  expect(
    screen.getByText("37 addresses are not located yet"),
  ).toBeInTheDocument();
}

describe("DatasetLocationsSection while an unchanged answer is read again", () => {
  it("stays as it is while the query engine reads expired columns", async () => {
    const { shownTexts } = await renderKnownSection();
    const reviewButton = screen.getByRole("button", REVIEW_BUTTON);
    const columnsKey = [
      ...COLUMNS_KEY,
      "getAll",
      where("dataset_id", "in", [DATASET_ID]),
    ];
    act(() => {
      harness.queryClient.setQueryData(columnsKey, ALL_COLUMNS, {
        updatedAt: Date.now() - SEVEN_MINUTES_MS,
      });
    });
    const sameColumns = createDeferred<unknown[]>();
    mocks.getColumns.mockReturnValueOnce(sameColumns.promise);

    act(() => {
      void CatalogReads.readDatasetColumns([DATASET_ID], {
        allowStaleFallback: false,
      });
    });
    await settle();
    expect(mocks.getColumns).toHaveBeenCalledTimes(2);
    _expectSameSection(reviewButton);
    sameColumns.resolve(structuredClone(ALL_COLUMNS));
    await settle();

    _expectSameSection(reviewButton);
    expect(shownTexts).toEqual([]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
  });

  it.each([
    {
      what: "settings",
      reread: () => {
        harness.getBindingMock.mockResolvedValue(
          createGeocodingBindingFixture(),
        );
        return CatalogReads.getGeocodingBindingQuery(DATASET_ID).queryKey;
      },
    },
    {
      what: "found locations",
      reread: () => {
        harness.getFoundMock.mockResolvedValue(
          makeRows({ found: 2, notFound: 1 }),
        );
        return CatalogReads.getFoundLocationsQuery(DATASET_ID).queryKey;
      },
    },
  ])("stays as it is over a routine read of the $what", async ({ reread }) => {
    const { shownTexts } = await renderKnownSection();
    const reviewButton = screen.getByRole("button", REVIEW_BUTTON);
    const queryKey = reread();

    await act(async () => {
      await harness.queryClient.refetchQueries({ queryKey });
    });
    await settle();

    _expectSameSection(reviewButton);
    expect(shownTexts).toEqual([]);
  });
});
