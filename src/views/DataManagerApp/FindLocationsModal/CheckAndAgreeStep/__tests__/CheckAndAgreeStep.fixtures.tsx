/** The "Check and agree" page in a window, for its tests. */
import { expect, vi } from "vitest";
import { fireEvent, screen } from "@/test-utils";
import { TEST_DRAFT } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  createTestContextValue,
  renderInFindLocationsContext,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.fixtures";
import { makeSavedSettingsQuery } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import { collectFromTestRows } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import { CheckAndAgreeStep } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/CheckAndAgreeStep";
import type { CollectAddressChainsResult } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type {
  AgreedRunSummary,
  FindLocationsServices,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { FindLocationsContextValue } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import type { Mock } from "vitest";

/** The rendered page, and what it was given. */
type RenderedStep = {
  beginAgreement: Mock<() => string>;
  onAgreed: Mock<(summary: AgreedRunSummary) => void>;
  services: FindLocationsServices;
  changeContext: (overrides: Partial<FindLocationsContextValue>) => void;
};

/** Renders the page in a window whose calls the test can change. */
export function renderStep(
  contextOverrides: Partial<FindLocationsContextValue> = {},
): RenderedStep {
  const contextValue = createTestContextValue(contextOverrides);
  // The server holds the settings the page shows.
  makeSavedSettingsQuery(contextValue.saved ?? null);
  let agreementCount = 0;
  const beginAgreement = vi.fn(() => {
    agreementCount += 1;
    return `agreement ${agreementCount}`;
  });
  const onAgreed = vi.fn<(summary: AgreedRunSummary) => void>();
  const { changeContext } = renderInFindLocationsContext(
    <CheckAndAgreeStep
      draft={TEST_DRAFT}
      onBack={vi.fn()}
      beginAgreement={beginAgreement}
      onAgreed={onAgreed}
    />,
    contextValue,
  );
  return {
    beginAgreement,
    onAgreed,
    services: contextValue.services,
    changeContext: (overrides: Partial<FindLocationsContextValue>) => {
      changeContext({ ...contextValue, ...overrides });
    },
  };
}

/** Collects the test rows, with `overrides` in place of what they hold. */
export function collectWith(
  overrides: Partial<CollectAddressChainsResult>,
): FindLocationsServices["collectAddressChains"] {
  return vi.fn(async (options) => {
    return { ...collectFromTestRows(options), ...overrides };
  });
}

/** The "Agree and preview" button. */
export function getAgreeButton(): HTMLElement {
  return screen.getByRole("button", { name: "Agree and preview" });
}

/** Waits for the counts, then presses "Agree and preview". */
export async function agree(): Promise<void> {
  await screen.findByRole("row", { name: "Rows 4" });
  fireEvent.click(getAgreeButton());
}

/** Asserts that neither a lookup nor a run was sent. */
export function expectNoAddressSent(services: FindLocationsServices): void {
  expect(services.searchAddress).not.toHaveBeenCalled();
  expect(services.startRun).not.toHaveBeenCalled();
}
