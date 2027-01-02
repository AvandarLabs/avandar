/** An open Find locations window, as the app shows it in a workspace. */
import { ModalsProvider } from "@mantine/modals";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { vi } from "vitest";
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import { act, fireEvent, render, screen } from "@/test-utils";
import {
  makeSavedSettings,
  TEST_DATASET_ID,
  TEST_USER_ID,
  TEST_WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  makeSavedSettingsQuery,
  resetFindLocationsTestState,
  TEST_QUERY_CLIENT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import { createFakeServices } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import { resetTestWorkspace } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.workspace.fixtures";
import {
  getJobTicket,
  signInForJobs,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import { openFindLocationsModal } from "@/views/DataManagerApp/FindLocationsModal/openFindLocationsModal";
import type { User } from "$/models/User/User";
import type {
  FindLocationsServices,
  LocationsRunOwner,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { OpenFindLocationsModalOptions } from "@/views/DataManagerApp/FindLocationsModal/openFindLocationsModal";

/** An address of the test dataset, as the pages write it. */
export const SHOWN_ADDRESS = /Calle Falsa 123/;

/** Signs the test person in, for the dataset and for background jobs. */
export async function signInTestPerson(): Promise<void> {
  // The query also signs the person in to read the dataset.
  makeSavedSettingsQuery(null);
  await signInForJobs(TEST_USER_ID as User.Id);
}

/** What the auth library reports when the same person signs in once more. */
export function signInAgain(): void {
  act(() => {
    LocationReadScope.onAuthChange("SIGNED_IN", TEST_USER_ID);
  });
}

/** The session and access a window for the test dataset opens with now. */
export function makeLiveRunOwner(): LocationsRunOwner {
  const target = {
    workspaceId: TEST_WORKSPACE_ID,
    datasetId: TEST_DATASET_ID,
  };
  const accessToken = LocationReadScopeGuard.getToken(target);
  if (accessToken === undefined) {
    throw new Error("Expected a signed-in person");
  }
  return { ...target, ticket: getJobTicket(), accessToken };
}

/** Fake services of a dataset with saved settings, opened at the agreement. */
export function createServicesWithSavedSettings(
  overrides: Partial<FindLocationsServices> = {},
): FindLocationsServices {
  const savedQuery = makeSavedSettingsQuery(makeSavedSettings());
  return createFakeServices({
    getSavedSettingsQuery: () => {
      return savedQuery;
    },
    ...overrides,
  });
}

/** Opens the window for the test dataset, in StrictMode as the app does. */
export function openTestWindow(
  options: Partial<OpenFindLocationsModalOptions> = {},
): { onRunStarted: ReturnType<typeof vi.fn> } {
  const onRunStarted = vi.fn();
  render(
    <StrictMode>
      <QueryClientProvider client={TEST_QUERY_CLIENT}>
        <ModalsProvider modalProps={{ transitionProps: { duration: 0 } }}>
          {null}
        </ModalsProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
  act(() => {
    openFindLocationsModal({
      datasetId: TEST_DATASET_ID,
      initialStep: "confirm",
      onRunStarted,
      ...options,
    });
  });
  return { onRunStarted };
}

/** Agrees, and goes on to the page that starts the run. */
export async function goToStartPage(): Promise<void> {
  await screen.findByRole("row", { name: "Rows 4" });
  fireEvent.click(screen.getByRole("button", { name: "Agree and preview" }));
  await screen.findAllByText("Exact address");
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByRole("heading", { name: "Ready to find locations" });
}

/** Closes what a test opened and signs the test person out everywhere. */
export function resetTestWindow(): void {
  resetFindLocationsTestState();
  JobSession.__resetForTests();
  JobTransport.__resetForTests();
  resetTestWorkspace();
}
