import { MAX_GEOCODE_TEXT_LENGTH } from "@sbfn/geocode/createGeoapifyGeocoder/createGeoapifyGeocoder";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import {
  resetFindLocationsTestState,
  TEST_QUERY_CLIENT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import {
  openWindow,
  press,
  openPreview,
  makeNumberedChains,
} from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/__tests__/PreviewStep.fixtures";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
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

describe("the matches", () => {
  it("looks up each example once, in the agreed country and language", async () => {
    const { services } = openPreview({ agreed: { language: "zh" } });

    expect(await screen.findAllByText("Exact address")).toHaveLength(2);
    expect(screen.getByText("District or town")).toBeInTheDocument();
    expect(await screen.findByText("Map of 3 results")).toBeInTheDocument();
    expect(services.searchAddress).toHaveBeenCalledTimes(3);
    expect(services.searchAddress).toHaveBeenCalledWith({
      signal: expect.any(AbortSignal),
      text: "Calle Falsa 123, Miraflores, Lima, Peru",
      countryCode: "pe",
      language: "zh",
    });
  });

  it("credits both sources of the matches", () => {
    openPreview();

    expect(
      screen.getByRole("link", { name: "Powered by Geoapify" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "© OpenStreetMap contributors" }),
    ).toBeInTheDocument();
  });

  it("says when an example has no match, and shows no map without one", async () => {
    openPreview({
      services: {
        searchAddress: vi.fn(async () => {
          return [];
        }),
      },
    });

    expect(await screen.findAllByText("No match found")).toHaveLength(3);
    expect(screen.queryByText(/^Map of/)).not.toBeInTheDocument();
  });

  it("looks up at most five examples", async () => {
    const { services } = openPreview({
      agreed: { chains: makeNumberedChains(6) },
    });

    expect(await screen.findAllByText("Exact address")).toHaveLength(5);
    expect(services.searchAddress).toHaveBeenCalledTimes(5);
  });

  it("looks up a text two examples share only once", async () => {
    const [first, second] = makeNumberedChains(2);
    const { services } = openPreview({
      agreed: { chains: [first!, { ...second!, levels: first!.levels }] },
    });

    expect(await screen.findAllByText("Exact address")).toHaveLength(2);
    expect(services.searchAddress).toHaveBeenCalledTimes(1);
  });

  it("does not send a text longer than the search takes, and says why", async () => {
    const [chain] = makeNumberedChains(1);
    const makeChainOfLength = (length: number): GeocodeChain => {
      const text = "a".repeat(length);
      return {
        ...chain!,
        addressKey: text,
        levels: [{ level: 0, text: ` ${text} ` }],
      };
    };
    const { services } = openPreview({
      agreed: {
        chains: [
          makeChainOfLength(MAX_GEOCODE_TEXT_LENGTH),
          makeChainOfLength(MAX_GEOCODE_TEXT_LENGTH + 1),
        ],
      },
    });

    expect(
      await screen.findByText(
        "Too long to preview. The run can still look it up.",
      ),
    ).toBeInTheDocument();
    expect(services.searchAddress).toHaveBeenCalledTimes(1);
    expect(services.searchAddress).toHaveBeenCalledWith(
      expect.objectContaining({
        text: ` ${"a".repeat(MAX_GEOCODE_TEXT_LENGTH)} `,
      }),
    );
  });
});

describe("how often the preview sends", () => {
  it("sends nothing until the person agrees", () => {
    const { services } = openWindow();

    expect(services.searchAddress).not.toHaveBeenCalled();
  });

  it("sends nothing more on returning from the run, focus, or reconnecting", async () => {
    const { changeContext, services } = openPreview();
    await screen.findAllByText("Exact address");

    press("Next");
    press("Back from the run");
    fireEvent.focus(window);
    fireEvent(window, new Event("online"));
    changeContext({});

    expect(screen.getAllByText("Exact address")).toHaveLength(2);
    expect(services.searchAddress).toHaveBeenCalledTimes(3);
  });

  it("looks up again after a new agreement", async () => {
    const { services } = openPreview();
    await screen.findAllByText("Exact address");

    press("Back");
    expect(services.searchAddress).toHaveBeenCalledTimes(3);
    press("Agree");

    expect(await screen.findAllByText("Exact address")).toHaveLength(2);
    expect(services.searchAddress).toHaveBeenCalledTimes(6);
  });

  it("keeps no address in the query or mutation cache", async () => {
    openPreview();
    await screen.findAllByText("Exact address");

    expect(TEST_QUERY_CLIENT.getQueryCache().getAll()).toEqual([]);
    expect(TEST_QUERY_CLIENT.getMutationCache().getAll()).toEqual([]);
  });
});

describe("moving on", () => {
  it("goes back to the address choice, which ends the agreement", async () => {
    openPreview();
    await screen.findAllByText("Exact address");

    press("Back");

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Agree" })).toBeInTheDocument();
    });
  });
});
