import { useQuery } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { render, screen } from "@/test-utils";
import {
  makeSavedSettings,
  TEST_COLUMNS,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  createTestContextValue,
  renderInFindLocationsContext,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.fixtures";
import {
  makeSavedSettingsQuery,
  resetFindLocationsTestState,
  TEST_QUERY_CLIENT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import { createFakeServices } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import { useFindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";

/** Shows the saved country as a page would read it. */
function SavedCountry() {
  const { datasetId, services } = useFindLocationsContext();
  const { data: saved } = useQuery(services.getSavedSettingsQuery(datasetId));
  const countryCode = saved?.countryCode ?? "none";
  return <p>{saved === undefined ? "Loading" : `Saved: ${countryCode}`}</p>;
}

afterEach(() => {
  resetFindLocationsTestState();
  vi.restoreAllMocks();
});

describe("useFindLocationsContext", () => {
  it("throws outside the flow", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => {
      render(<SavedCountry />);
    }).toThrow("useFindLocationsContext must be used inside FindLocationsFlow");
  });

  it.each([
    { label: "saved settings", saved: makeSavedSettings(), text: "Saved: pe" },
    { label: "no saved settings", saved: undefined, text: "Saved: none" },
  ])("lets a page read $label", async ({ saved, text }) => {
    const services = createFakeServices({
      getSavedSettingsQuery: () => {
        return makeSavedSettingsQuery(saved ?? null);
      },
    });

    renderInFindLocationsContext(
      <SavedCountry />,
      createTestContextValue({ saved, services }),
    );

    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});

describe("resetFindLocationsTestState", () => {
  it("signs the test person out and drops what they read", async () => {
    await TEST_QUERY_CLIENT.fetchQuery(
      makeSavedSettingsQuery(makeSavedSettings()),
    );
    expect(LocationReadScope.getAuthenticatedUserId()).toBeDefined();

    resetFindLocationsTestState();

    expect(LocationReadScope.getAuthenticatedUserId()).toBeUndefined();
    expect(TEST_QUERY_CLIENT.getQueryCache().getAll()).toHaveLength(0);
  });
});

describe("createTestContextValue", () => {
  it("offers every stored column when nothing is saved", () => {
    const { choices, saved } = createTestContextValue();

    expect(saved).toBeUndefined();
    expect(choices).toStrictEqual(TEST_COLUMNS);
  });
});
