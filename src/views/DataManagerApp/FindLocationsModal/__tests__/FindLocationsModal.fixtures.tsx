/** What a page of Find locations renders in, for the tests of one page. */
import { QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import { render } from "@/test-utils";
import {
  TEST_COLUMNS,
  TEST_DATASET_ID,
  TEST_USER_ID,
  TEST_WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { TEST_QUERY_CLIENT } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import { createFakeServices } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import { listAddressColumnChoices } from "@/views/DataManagerApp/FindLocationsModal/addressColumnChoices/addressColumnChoiceHelpers";
import { FindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import type { FindLocationsContextValue } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import type { RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

/**
 * What a page reads when nothing is saved yet. Overrides replace single
 * fields, and the choices follow the overridden columns and settings.
 */
export function createTestContextValue(
  overrides: Partial<FindLocationsContextValue> = {},
): FindLocationsContextValue {
  return {
    datasetId: TEST_DATASET_ID,
    workspaceId: TEST_WORKSPACE_ID,
    userId: TEST_USER_ID,
    services: createFakeServices(),
    columns: TEST_COLUMNS,
    choices: listAddressColumnChoices({
      columns: overrides.columns ?? TEST_COLUMNS,
      saved: overrides.saved,
    }),
    saved: undefined,
    setupStatus: "current",
    readSetupAgain: vi.fn(),
    onRunStarted: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
}

/**
 * Renders a page of the flow on its own. It uses `TEST_QUERY_CLIENT`, so call
 * `resetFindLocationsTestState` in `afterEach`. `changeContext` shows the same
 * page again after the dataset, its settings or its columns changed.
 */
export function renderInFindLocationsContext(
  ui: ReactElement,
  contextValue: FindLocationsContextValue,
): RenderResult & {
  changeContext: (contextValue: FindLocationsContextValue) => void;
} {
  let currentValue = contextValue;
  const result = render(ui, {
    wrapper: ({ children }: { children: ReactNode }) => {
      return (
        <QueryClientProvider client={TEST_QUERY_CLIENT}>
          <FindLocationsContext.Provider value={currentValue}>
            {children}
          </FindLocationsContext.Provider>
        </QueryClientProvider>
      );
    },
  });
  return {
    ...result,
    changeContext: (nextValue) => {
      currentValue = nextValue;
      result.rerender(ui);
    },
  };
}
