import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@/test-utils";
import {
  CITY_COLUMN,
  DISTRICT_COLUMN,
  makeChain,
  makeSavedSettings,
  SAN_ISIDRO_CHAIN,
  TEST_COLUMNS,
  TEST_WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { resetFindLocationsTestState } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import { createFakeServices } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import {
  renderStep,
  collectWith,
  getAgreeButton,
  expectNoAddressSent,
} from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/__tests__/CheckAndAgreeStep.fixtures";
import type { CollectAddressChainsResult } from "@/clients/qetl/QueryMediator/QueryMediator.types";

afterEach(() => {
  resetFindLocationsTestState();
});

describe("what the page shows", () => {
  it("names the outside service and counts what the run needs", async () => {
    renderStep();

    expect(
      await screen.findByRole("row", { name: "Rows 4" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("row", { name: "Distinct addresses 3" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("row", { name: "Already looked up 0" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("row", { name: "Lookups this run needs 3" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("row", { name: "Lookups left this month 500" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Geoapify, an outside location service/),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Calle Falsa 123, Miraflores, Lima, Peru"),
    ).toBeInTheDocument();
  });

  it("counts only addresses not looked up yet when the settings stay", async () => {
    const services = createFakeServices({
      collectAddressChains: collectWith({
        chains: [SAN_ISIDRO_CHAIN],
        missingAddressCount: 1,
      }),
    });
    renderStep({ services, saved: makeSavedSettings() });

    expect(
      await screen.findByRole("row", { name: "Already looked up 2" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("row", { name: "Lookups this run needs 1" }),
    ).toBeInTheDocument();
    expect(services.collectAddressChains).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: TEST_WORKSPACE_ID,
        onlyMissing: true,
      }),
    );
    expect(
      screen.queryByText(/discards the locations already found/),
    ).not.toBeInTheDocument();
  });

  it("warns that a new country discards the locations already found", async () => {
    const { services } = renderStep({
      saved: makeSavedSettings({ countryCode: "cl" }),
    });

    expect(
      await screen.findByText(/discards the locations already found/),
    ).toBeInTheDocument();
    expect(services.collectAddressChains).toHaveBeenCalledWith(
      expect.objectContaining({ onlyMissing: false }),
    );
  });

  it("counts again and warns when the saved settings change meanwhile", async () => {
    const { changeContext, services } = renderStep({
      saved: makeSavedSettings(),
    });
    await screen.findByRole("row", { name: "Rows 4" });

    changeContext({
      saved: makeSavedSettings({
        addressColumnIds: [CITY_COLUMN.id],
        updatedAt: "2026-12-20T11:00:00.000001+00:00",
      }),
    });

    expect(
      await screen.findByText(/discards the locations already found/),
    ).toBeInTheDocument();
    expect(services.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it("counts again when the same settings were saved again elsewhere", async () => {
    const { changeContext, services } = renderStep({
      saved: makeSavedSettings(),
    });
    await screen.findByRole("row", { name: "Rows 4" });

    // Saving another country and then this one again discards every location.
    changeContext({
      saved: makeSavedSettings({
        updatedAt: "2026-12-20T11:00:00.000001+00:00",
      }),
    });

    await waitFor(() => {
      expect(services.collectAddressChains).toHaveBeenCalledTimes(2);
    });
  });

  it("never shows one person's addresses to the next", async () => {
    const { changeContext } = renderStep();
    await screen.findByRole("row", { name: "Rows 4" });

    changeContext({
      userId: "another person",
      services: createFakeServices({
        collectAddressChains: vi.fn(() => {
          return new Promise<never>(() => {});
        }),
      }),
    });

    expect(screen.getByLabelText("Counting addresses")).toBeInTheDocument();
    expect(screen.queryByText(/Calle Falsa 123/)).not.toBeInTheDocument();
    expect(getAgreeButton()).toBeDisabled();
  });
});

describe("when there is nothing to agree to", () => {
  it.each<{
    label: string;
    collected: Partial<CollectAddressChainsResult>;
    text: RegExp;
  }>([
    {
      label: "every address was looked up",
      collected: { chains: [], missingAddressCount: 0 },
      text: /Every address in this dataset has already been looked up/,
    },
    {
      label: "the chosen columns are blank",
      collected: {
        chains: [],
        missingAddressCount: 0,
        distinctAddressCount: 0,
      },
      text: /The chosen columns hold no addresses/,
    },
  ])("says so when $label", async ({ collected, text }) => {
    renderStep({
      saved: makeSavedSettings(),
      services: createFakeServices({
        collectAddressChains: collectWith(collected),
      }),
    });

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(getAgreeButton()).toBeDisabled();
  });

  it("says how to go on when the addresses cannot be counted", async () => {
    renderStep({
      services: createFakeServices({
        getAllowance: vi.fn(async () => {
          throw new Error("The read failed");
        }),
      }),
    });

    expect(
      await screen.findByText("The addresses could not be counted"),
    ).toBeInTheDocument();
    expect(getAgreeButton()).toBeDisabled();
  });

  it("asks for a new choice when an address column is gone", async () => {
    const { changeContext, services } = renderStep();
    await screen.findByRole("row", { name: "Rows 4" });

    changeContext({
      choices: TEST_COLUMNS.filter((column) => {
        return column !== DISTRICT_COLUMN;
      }),
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Part of the address is missing",
    );
    expect(getAgreeButton()).toBeDisabled();
    expect(services.collectAddressChains).toHaveBeenCalledTimes(1);
  });
});

describe("the size limit of one address", () => {
  function _renderWithAddress(addressText: string) {
    return renderStep({
      services: createFakeServices({
        collectAddressChains: collectWith({
          chains: [makeChain({ addressText }), SAN_ISIDRO_CHAIN],
        }),
      }),
    });
  }

  it("lets the person agree to an address of exactly 2,000 bytes", async () => {
    _renderWithAddress("é".repeat(1000));
    await screen.findByRole("row", { name: "Rows 4" });

    expect(getAgreeButton()).toBeEnabled();
  });

  it("refuses the whole selection for one address of 2,001 bytes", async () => {
    const { beginAgreement, services } = _renderWithAddress(
      `${"é".repeat(1000)}a`,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "These addresses cannot be sent",
    );
    expect(screen.queryByText("Examples of what is sent")).toBeNull();
    expect(getAgreeButton()).toBeDisabled();
    fireEvent.click(getAgreeButton());

    expect(beginAgreement).not.toHaveBeenCalled();
    expect(services.saveSettings).not.toHaveBeenCalled();
    expectNoAddressSent(services);
  });
});
