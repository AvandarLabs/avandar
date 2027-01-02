/** Presses while the code of Find locations still loads. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDeferred } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { settle } from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { fireEvent, screen } from "@/test-utils";
import {
  FIND_BUTTON,
  renderKnownSection,
  setUpSectionTest,
  SETTINGS_BUTTON,
  tearDownSectionTest,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/__tests__/DatasetLocationsSection.fixtures";

/** Loads and opens the window. Its promise settles once it is open. */
const { openFindLocations } = vi.hoisted(() => {
  return { openFindLocations: vi.fn() };
});

vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/FindLocationsMenuItem/useOpenFindLocations",
  () => {
    return {
      useOpenFindLocations: () => {
        return openFindLocations;
      },
    };
  },
);

beforeEach(() => {
  setUpSectionTest();
  openFindLocations.mockReset();
});

afterEach(tearDownSectionTest);

describe("DatasetLocationsSection while Find locations loads", () => {
  it("opens one window for several presses, and another one afterwards", async () => {
    const opening = createDeferred<void>();
    openFindLocations.mockReturnValueOnce(opening.promise);
    openFindLocations.mockResolvedValue(undefined);
    await renderKnownSection();

    fireEvent.click(screen.getByRole("button", FIND_BUTTON));
    await settle();
    fireEvent.click(screen.getByRole("button", FIND_BUTTON));
    await settle();
    fireEvent.click(screen.getByRole("button", SETTINGS_BUTTON));
    await settle();

    expect(openFindLocations).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ initialStep: "confirm" }),
    );
    opening.resolve();
    await settle();
    fireEvent.click(screen.getByRole("button", SETTINGS_BUTTON));
    expect(openFindLocations).toHaveBeenCalledTimes(2);
    expect(openFindLocations).toHaveBeenLastCalledWith(
      expect.objectContaining({ initialStep: "setup" }),
    );
  });
});
