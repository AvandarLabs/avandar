import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GeocodeRequestError } from "$/ServerApiClient";
import { act, cleanup, screen } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import {
  makeCandidate,
  makeSavedSettings,
  TEST_CHAINS,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { resetFindLocationsTestState } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import { createFakeServices } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import {
  openWindow,
  press,
  openPreview,
  makeHeldSearches,
} from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/__tests__/PreviewStep.fixtures";
import type { PreviewResult } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewResultFromChainAndCandidate/makePreviewResultFromChainAndCandidate";

// MapLibre needs WebGL, which the test DOM does not have.
vi.mock(
  "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMap/PreviewMap",
  () => {
    return {
      PreviewMap: ({ results }: { results: readonly PreviewResult[] }) => {
        return <p>{`Map of ${results.length} results`}</p>;
      },
    };
  },
);

beforeEach(() => {
  vi.spyOn(Logger, "warn").mockImplementation(() => {});
});

afterEach(() => {
  resetFindLocationsTestState();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("when the agreement ends during the lookups", () => {
  it("stops the searches and ignores their late answers", async () => {
    const { getSignals, searchAddress, searches } = makeHeldSearches();
    openPreview({ services: { searchAddress } });
    expect(getSignals()).toHaveLength(3);

    press("Back");
    expect(
      getSignals().every((signal) => {
        return signal?.aborted;
      }),
    ).toBe(true);
    press("Agree");
    await act(async () => {
      searches.slice(0, 3).forEach((search) => {
        search.resolve([makeCandidate({ text: "late answer" })]);
      });
    });

    expect(screen.queryByText(/late answer/)).not.toBeInTheDocument();
    expect(
      screen.getByLabelText("Looking up the examples"),
    ).toBeInTheDocument();
  });

  it("stops the searches when the window closes", () => {
    const { getSignals, searchAddress } = makeHeldSearches();
    openPreview({ services: { searchAddress } });

    cleanup();

    expect(
      getSignals().every((signal) => {
        return signal?.aborted;
      }),
    ).toBe(true);
  });

  it("asks for a new agreement once newer settings are saved elsewhere", async () => {
    const { getSignals, searchAddress } = makeHeldSearches();
    const { changeContext } = openPreview({ services: { searchAddress } });

    changeContext({
      saved: makeSavedSettings({
        updatedAt: "2026-12-20T11:00:00.000001+00:00",
      }),
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The address settings changed",
    );
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(
      getSignals().every((signal) => {
        return signal?.aborted;
      }),
    ).toBe(true);
    expect(searchAddress).toHaveBeenCalledTimes(3);
  });

  it("needs a new agreement even if the newer settings are removed again", async () => {
    const { changeContext, services } = openPreview();
    await screen.findAllByText("Exact address");
    changeContext({
      saved: makeSavedSettings({
        updatedAt: "2026-12-20T11:00:00.000001+00:00",
      }),
    });

    changeContext({ saved: undefined });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The address settings changed",
    );
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(services.searchAddress).toHaveBeenCalledTimes(3);
  });

  it("stops the searches once the shown settings are removed", () => {
    const { getSignals, searchAddress } = makeHeldSearches();
    const { changeContext } = openPreview({ services: { searchAddress } });

    changeContext({
      saved: makeSavedSettings({
        updatedAt: "2026-12-20T11:00:00.000001+00:00",
      }),
    });
    changeContext({ saved: undefined });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The address settings changed",
    );
    expect(
      getSignals().every((signal) => {
        return signal?.aborted;
      }),
    ).toBe(true);
  });

  it("goes on while the settings read before the save are still shown", async () => {
    const { changeContext } = openPreview();

    changeContext({
      saved: makeSavedSettings({
        updatedAt: "2026-12-20T09:00:00+00:00",
      }),
    });

    expect(await screen.findAllByText("Exact address")).toHaveLength(2);
  });
});

describe("when the session ends after the person agreed", () => {
  function _expectEndedPreview(): void {
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The earlier agreement has ended",
    );
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.queryByText("Exact address")).not.toBeInTheDocument();
  }

  it("clears the matches, sends nothing, and asks for a new agreement", async () => {
    const { changeContext, services } = openPreview();
    await screen.findAllByText("Exact address");
    const nextServices = createFakeServices();

    changeContext({ userId: "another person", services: nextServices });

    _expectEndedPreview();
    expect(services.searchAddress).toHaveBeenCalledTimes(3);
    expect(nextServices.searchAddress).not.toHaveBeenCalled();
  });

  it("stops the searches still open", () => {
    const { getSignals, searchAddress } = makeHeldSearches();
    const { changeContext } = openPreview({ services: { searchAddress } });

    changeContext({ services: createFakeServices() });

    _expectEndedPreview();
    expect(
      getSignals().every((signal) => {
        return signal?.aborted;
      }),
    ).toBe(true);
  });

  it("leaves the run page", async () => {
    const { changeContext } = openPreview();
    await screen.findAllByText("Exact address");
    press("Next");

    changeContext({ services: createFakeServices() });

    _expectEndedPreview();
  });

  it("looks up with the new session's calls after a new agreement", async () => {
    const { changeContext, services } = openPreview();
    await screen.findAllByText("Exact address");
    const nextServices = createFakeServices();
    changeContext({ services: nextServices });

    press("Back");
    press("Agree");

    expect(await screen.findAllByText("Exact address")).toHaveLength(2);
    expect(nextServices.searchAddress).toHaveBeenCalledTimes(3);
    expect(services.searchAddress).toHaveBeenCalledTimes(3);
  });
});

describe("when lookups fail", () => {
  it.each([
    { status: 429, title: "Too many address lookups right now" },
    { status: 0, title: "The preview could not be loaded" },
  ])(
    "explains status $status, sends nothing again, and lets the person go on",
    async ({ status, title }) => {
      const { services } = openPreview({
        services: {
          searchAddress: vi.fn(async () => {
            throw new GeocodeRequestError(status);
          }),
        },
      });

      expect(await screen.findByRole("alert")).toHaveTextContent(title);
      expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
      expect(services.searchAddress).toHaveBeenCalledTimes(3);
    },
  );

  it("keeps the matches of the lookups that worked", async () => {
    const { services } = openWindow();
    vi.mocked(services.searchAddress).mockRejectedValueOnce(
      new GeocodeRequestError(504),
    );

    press("Agree");

    expect(
      await screen.findByText(
        "Could not be looked up right now. The run can still look it up.",
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Exact address")).toHaveLength(1);
    expect(screen.getByText("District or town")).toBeInTheDocument();
  });

  it("logs the statuses and no address", async () => {
    openPreview({
      services: {
        searchAddress: vi.fn(async ({ text }) => {
          throw Object.assign(new Error(text), { text });
        }),
      },
    });
    await screen.findByRole("alert");

    const logged = JSON.stringify(vi.mocked(Logger.warn).mock.calls);
    expect(logged).toContain("preview");
    TEST_CHAINS.forEach((chain) => {
      expect(logged).not.toContain(chain.addressText);
    });
  });

  it("stops waiting for a search that never answers", async () => {
    vi.useFakeTimers();
    const { searchAddress } = makeHeldSearches();
    openPreview({ services: { searchAddress } });
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The preview could not be loaded",
    );
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });
});
