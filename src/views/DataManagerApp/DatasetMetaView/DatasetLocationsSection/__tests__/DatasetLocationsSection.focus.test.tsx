/** Where the keyboard focus goes once the Find locations window closes. */
import { modals, ModalsProvider } from "@mantine/modals";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDeferred } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  DATASET_ID,
  settle,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { createGeocodingBindingFixture } from "@/test-utils/createGeocodingBindingFixture";
import {
  FIND_BUTTON,
  renderKnownSection,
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

  it("returns to the section after an earlier opening failed", async () => {
    await renderKnownSection();
    sectionMocks.openModal.mockImplementationOnce(() => {
      throw new Error("Made-up load failure");
    });
    fireEvent.click(_focusButton(SETTINGS_BUTTON));
    await settleModalImport();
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
