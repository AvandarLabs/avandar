/** The Find locations pages without a modal, and the way through them. */
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@/test-utils";
import { pickMantineSelectOption } from "@/test-utils/pickMantineSelectOption";
import {
  TEST_DATASET_ID,
  TEST_USER_ID,
  TEST_WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { TEST_QUERY_CLIENT } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import { FindLocationsFlow } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsFlow";
import type {
  FindLocationsInitialStep,
  FindLocationsServices,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { Mock } from "vitest";

/** Shows the flow for the test dataset, in StrictMode as the app does. */
export function renderFlow(
  options: Readonly<{
    services: FindLocationsServices;
    initialStep?: FindLocationsInitialStep;
  }>,
): { onRunStarted: Mock; onClose: Mock } {
  const onRunStarted = vi.fn();
  const onClose = vi.fn();
  render(
    <StrictMode>
      <QueryClientProvider client={TEST_QUERY_CLIENT}>
        <FindLocationsFlow
          datasetId={TEST_DATASET_ID}
          workspaceId={TEST_WORKSPACE_ID}
          userId={TEST_USER_ID}
          services={options.services}
          initialStep={options.initialStep}
          onRunStarted={onRunStarted}
          onClose={onClose}
        />
      </QueryClientProvider>
    </StrictMode>,
  );
  return { onRunStarted, onClose };
}

/** The names of the chosen address columns, once the address page shows. */
export async function findChosenColumnNames(): Promise<
  ReadonlyArray<string | null>
> {
  const chosenList = await screen.findByRole("list", {
    name: "Address columns, most specific first",
  });
  return within(chosenList)
    .getAllByRole("listitem")
    .map((item) => {
      return item.textContent;
    });
}

/** Keeps the suggested columns, picks Peru, and waits for the count. */
export async function goToAgreement(): Promise<void> {
  expect(await findChosenColumnNames()).toEqual(["street", "district", "city"]);
  pickMantineSelectOption("Country", "Peru");
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByRole("row", { name: "Rows 4" });
}

/** Agrees on the agreement page and waits for the previewed matches. */
export async function agreeAndWaitForPreview(): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "Agree and preview" }));
  await screen.findAllByText("Exact address");
}
