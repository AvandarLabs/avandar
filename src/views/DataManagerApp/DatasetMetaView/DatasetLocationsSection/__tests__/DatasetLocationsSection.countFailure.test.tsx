/** What the section says when a dataset's addresses cannot be counted. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { createDeferred } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  DATASET_ID,
  makeCollected,
  mocks,
  settle,
  WORKSPACE_ID,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { Logger } from "@/utils/Logger";
import { fireEvent, screen, waitFor } from "@/test-utils";
import {
  renderSection,
  sectionMocks,
  SETTINGS_BUTTON,
  setUpSectionTest,
  tearDownSectionTest,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/__tests__/DatasetLocationsSection.fixtures";
import type { CollectAddressChainsResult } from "@/clients/qetl/QueryMediator/QueryMediator.types";

const FAILURE = {
  name: "The addresses could not be counted",
} as const;
const NEXT_STEP =
  "Try again in a moment, or reach out to support if it keeps happening.";
const RETRY = { name: "Try again" } as const;
const MISSING_HEADER_ERROR = new Error(
  "Required address columns are missing from the stored dataset file",
);

beforeEach(() => {
  setUpSectionTest();
  mocks.collectAddressChains.mockRejectedValue(MISSING_HEADER_ERROR);
});

afterEach(async () => {
  await tearDownSectionTest();
  vi.restoreAllMocks();
});

/** Shows the section until it says that the addresses were not counted. */
async function _renderFailed(): Promise<void> {
  renderSection();
  await screen.findByRole("heading", FAILURE);
}

function _expectNoFailure(): void {
  expect(screen.queryByRole("heading", FAILURE)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", RETRY)).not.toBeInTheDocument();
}

describe("the section when the addresses cannot be counted", () => {
  it("says so, with a next step, beside what it still knows", async () => {
    const warn = vi.spyOn(Logger, "warn");

    await _renderFailed();

    expect(screen.getByText(NEXT_STEP)).toBeInTheDocument();
    expect(screen.getByRole("button", RETRY)).toBeInTheDocument();
    expect(screen.getByText("3 addresses")).toBeInTheDocument();
    expect(screen.getByRole("button", SETTINGS_BUTTON)).toBeInTheDocument();
    expect(screen.queryByText(/not located yet/)).not.toBeInTheDocument();
    expect(screen.queryByText(/no longer in this/)).not.toBeInTheDocument();
    // The error's text can name an address, so only its class is logged.
    expect(warn).toHaveBeenCalledWith("Counting missing addresses failed", {
      errorName: "Error",
    });
  });

  it("says so once every try found the locations changed", async () => {
    mocks.collectAddressChains.mockRejectedValue(
      new LocationReadScopeError("dataset-epoch-mismatch"),
    );

    await _renderFailed();

    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(4);
  });

  it("says the same to someone who cannot edit", async () => {
    sectionMocks.canEdit = false;

    await _renderFailed();

    expect(screen.getByText(NEXT_STEP)).toBeInTheDocument();
    expect(screen.getByRole("button", RETRY)).toBeInTheDocument();
  });

  it.each([
    { missing: 5, prompts: ["5 addresses are not located yet"] },
    { missing: 0, prompts: [] },
  ])(
    "counts again on request, and shows nothing old while it does ($missing)",
    async ({ missing, prompts }) => {
      await _renderFailed();
      const recount = createDeferred<CollectAddressChainsResult>();
      mocks.collectAddressChains.mockReturnValueOnce(recount.promise);

      fireEvent.click(screen.getByRole("button", RETRY));

      await waitFor(_expectNoFailure);
      expect(screen.queryByText(/not located yet/)).not.toBeInTheDocument();
      expect(screen.getByTestId("place")).toContainElement(
        document.activeElement as HTMLElement,
      );
      recount.resolve(makeCollected(missing));
      await settle();
      _expectNoFailure();
      expect(
        screen.queryAllByText(/not located yet/).map((element) => {
          return element.textContent;
        }),
      ).toEqual(prompts);
      expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
    },
  );

  it("says so again when counting again fails", async () => {
    await _renderFailed();

    fireEvent.click(screen.getByRole("button", RETRY));
    await settle();

    expect(screen.getByRole("heading", FAILURE)).toBeInTheDocument();
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it.each([
    { when: "every address is located", answer: "none" as const },
    { when: "access is refused while counting", answer: "refused" as const },
  ])("says nothing when $when", async ({ answer }) => {
    if (answer === "none") {
      mocks.collectAddressChains.mockResolvedValue(makeCollected(0));
    } else {
      mocks.collectAddressChains.mockRejectedValue(
        new WorkspaceRelationsDeniedError({
          workspaceId: WORKSPACE_ID,
          deniedDatasetIds: [DATASET_ID],
        }),
      );
    }

    renderSection();
    await screen.findByText("3 addresses");
    await waitFor(() => {
      expect(mocks.collectAddressChains).toHaveBeenCalled();
    });
    await settle();

    _expectNoFailure();
  });
});
