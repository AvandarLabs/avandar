/** Where the keyboard focus goes once the Find locations window closes. */
import { modals, ModalsProvider } from "@mantine/modals";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDeferred } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  DATASET_ID,
  mocks,
  OUTPUT_COLUMNS,
  settle,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { createGeocodingBindingFixture } from "@/test-utils/createGeocodingBindingFixture";
import {
  FIND_BUTTON,
  renderKnownSection,
  renderSection,
  REVIEW_BUTTON,
  sectionMocks,
  setUpSectionTest,
  SETTINGS_BUTTON,
  settleModalImport,
  tearDownSectionTest,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/__tests__/DatasetLocationsSection.fixtures";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

const OPENERS = [SETTINGS_BUTTON, FIND_BUTTON];

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpSectionTest();
  render(<ModalsProvider>{null}</ModalsProvider>);
  sectionMocks.openModal.mockImplementation(() => {
    modals.open({
      title: "Made-up window",
      transitionProps: { duration: 0 },
      children: <button type="button">Agree</button>,
    });
  });
});

afterEach(async () => {
  act(() => {
    modals.closeAll();
  });
  await tearDownSectionTest();
});

/** Gives a button the focus, as pressing it does. */
function _focusButton(button: { name: string }): HTMLElement {
  const element = screen.getByRole("button", button);
  element.focus();
  return element;
}

/** Opens the window as a person does, who then has the focus in it. */
async function _openWindowFrom(button: { name: string }): Promise<HTMLElement> {
  const opener = _focusButton(button);
  fireEvent.click(opener);
  await settleModalImport();
  await waitFor(() => {
    expect(screen.getByRole("dialog")).toContainElement(
      document.activeElement as HTMLElement,
    );
  });
  return opener;
}

async function _closeWindow(): Promise<void> {
  act(() => {
    modals.closeAll();
  });
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  // The window gives the focus back a moment after it closed.
  await settle();
}

/**
 * Invalidates the settings, as saving them or a finished run does. What the
 * section shows goes away until they were read again.
 */
async function _startSettingsReread(): Promise<{
  finish: () => Promise<void>;
}> {
  const settings = createDeferred<DatasetGeocodingBinding.T>();
  harness.getBindingMock.mockReturnValueOnce(settings.promise);
  const { queryKey } = CatalogReads.getGeocodingBindingQuery(DATASET_ID);
  act(() => {
    void harness.queryClient.invalidateQueries({ queryKey });
  });
  await settle();
  expect(screen.getByTestId("place")).toHaveTextContent(/^$/);
  return {
    finish: async () => {
      settings.resolve(createGeocodingBindingFixture());
      await screen.findByText("3 addresses");
      await settle();
    },
  };
}

/** The element around everything the section shows. */
function _getSectionElement(): HTMLElement {
  return screen.getByTestId("place").firstElementChild as HTMLElement;
}

function _expectFocusInSection(): void {
  expect(document.activeElement).not.toBe(document.body);
  expect(screen.getByTestId("place")).toContainElement(
    document.activeElement as HTMLElement,
  );
}

describe("the focus after Find locations closes", () => {
  it.each(OPENERS)(
    "returns to the section when saving replaced the button $name",
    async (button) => {
      await renderKnownSection();
      const opener = await _openWindowFrom(button);
      const { finish } = await _startSettingsReread();
      await finish();
      expect(opener).not.toBeInTheDocument();

      await _closeWindow();

      _expectFocusInSection();
    },
  );

  it("stays in the section when the window closes before it is back", async () => {
    await renderKnownSection();
    await _openWindowFrom(SETTINGS_BUTTON);
    const { finish } = await _startSettingsReread();

    await _closeWindow();
    _expectFocusInSection();
    await finish();

    _expectFocusInSection();
  });

  it("stays in the section when the run that was started finishes", async () => {
    await renderKnownSection();
    await _openWindowFrom(SETTINGS_BUTTON);
    const saving = await _startSettingsReread();
    await saving.finish();
    await _closeWindow();

    const refreshing = await _startSettingsReread();
    _expectFocusInSection();
    await refreshing.finish();

    _expectFocusInSection();
  });

  it("returns to the section though it went elsewhere the last time", async () => {
    await renderKnownSection();
    await _openWindowFrom(SETTINGS_BUTTON);
    act(() => {
      modals.closeAll();
    });
    _focusButton(REVIEW_BUTTON);
    await settle();
    expect(screen.getByRole("button", REVIEW_BUTTON)).toHaveFocus();
    await _openWindowFrom(SETTINGS_BUTTON);
    const { finish } = await _startSettingsReread();
    await finish();

    await _closeWindow();

    _expectFocusInSection();
  });

  it.each(OPENERS)(
    "returns to the button $name when nothing was saved",
    async (button) => {
      await renderKnownSection();
      const opener = await _openWindowFrom(button);

      await _closeWindow();

      expect(opener).toHaveFocus();
    },
  );
});

describe("the focus when Find locations cannot be opened", () => {
  beforeEach(() => {
    sectionMocks.openModal.mockImplementation(() => {
      throw new Error("Made-up load failure");
    });
  });

  it.each(OPENERS)("returns to the button $name, just once", async (button) => {
    await renderKnownSection();
    const opener = _focusButton(button);

    fireEvent.click(opener);
    expect(opener).not.toHaveFocus();
    await settleModalImport();

    expect(opener).toHaveFocus();
    const section = _getSectionElement();
    section.focus();
    expect(section).toHaveFocus();
  });

  it.each(OPENERS)(
    "returns to the button $name pressed while the focus was elsewhere",
    async (button) => {
      await renderKnownSection();
      const opener = screen.getByRole("button", button);
      _focusButton(REVIEW_BUTTON);

      fireEvent.click(opener);
      await settleModalImport();

      expect(opener).toHaveFocus();
    },
  );

  it("returns to the repair button pressed while the focus was elsewhere", async () => {
    mocks.getColumns.mockResolvedValue(OUTPUT_COLUMNS);
    renderSection({
      reviewAction: <button type="button">Review locations</button>,
    });
    await screen.findByText(/columns used to find locations are no longer/);
    await settle();
    const opener = screen.getByRole("button", SETTINGS_BUTTON);
    _focusButton(REVIEW_BUTTON);

    fireEvent.click(opener);
    await settleModalImport();

    expect(opener).toHaveFocus();
  });

  it("stays in the section when the button is gone by then", async () => {
    await renderKnownSection();
    const opener = screen.getByRole("button", SETTINGS_BUTTON);
    _focusButton(REVIEW_BUTTON);
    fireEvent.click(opener);
    opener.remove();

    await settleModalImport();

    _expectFocusInSection();
  });

  it("stays where the person moved it meanwhile", async () => {
    await renderKnownSection();
    fireEvent.click(_focusButton(SETTINGS_BUTTON));
    const review = _focusButton(REVIEW_BUTTON);

    await settleModalImport();

    expect(review).toHaveFocus();
    const section = _getSectionElement();
    section.focus();
    expect(section).toHaveFocus();
  });
});

describe("the section's element while it has nothing to show", () => {
  it("takes no space once access ended after the window was opened", async () => {
    await renderKnownSection();
    await _openWindowFrom(SETTINGS_BUTTON);
    const section = _getSectionElement();
    expect(section).not.toHaveStyle({ position: "absolute" });
    harness.getDatasetByIdMock.mockResolvedValue(undefined);

    act(() => {
      LocationReadScope.revoke(DATASET_ID);
    });
    await settle();

    expect(section).toBeEmptyDOMElement();
    // Only an element out of the flow adds no gap between its neighbors.
    expect(section).toHaveStyle({ position: "absolute" });
  });
});
