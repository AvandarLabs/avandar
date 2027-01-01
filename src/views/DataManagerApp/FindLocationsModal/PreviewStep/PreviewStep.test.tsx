import { MAX_GEOCODE_TEXT_LENGTH } from "@sbfn/geocode/createGeoapifyGeocoder/createGeoapifyGeocoder";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GeocodeRequestError } from "$/ServerApiClient";
import { act, cleanup, fireEvent, screen, waitFor } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import {
  makeCandidate,
  makeChain,
  makeSavedSettings,
  TEST_CHAINS,
  TEST_DRAFT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  createTestContextValue,
  renderInFindLocationsContext,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.fixtures";
import {
  resetFindLocationsTestState,
  TEST_QUERY_CLIENT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import {
  createFakeServices,
  makeAgreedRunSummary,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import { useFindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import { useFindLocationsSteps } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/useFindLocationsSteps/useFindLocationsSteps";
import { PreviewStep } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewStep";
import { usePreviewLookups } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/usePreviewLookups";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type {
  AgreedRunSummary,
  FindLocationsServices,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { FindLocationsContextValue } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import type { PreviewResult } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/buildPreviewResult/buildPreviewResult";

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

/** The window as it stands from the agreement on, moved by plain buttons. */
function PreviewWindow(props: {
  agreed: Partial<AgreedRunSummary>;
}): JSX.Element {
  const { services } = useFindLocationsContext();
  const steps = useFindLocationsSteps({
    initialDraft: TEST_DRAFT,
    initialStep: "checkAndAgree",
  });
  const { page } = steps;
  const lookups = usePreviewLookups(
    "summary" in page ? page.summary : undefined,
  );
  if (page.step === "preview") {
    return (
      <PreviewStep
        lookups={lookups}
        onBack={steps.goBackToChooseAddress}
        onNext={steps.goToRun}
      />
    );
  }
  return page.step === "run" ? (
    <button onClick={steps.goBackToPreview}>Back from the run</button>
  ) : (
    <button
      onClick={() => {
        steps.goToCheckAndAgree();
        const agreementId = steps.beginAgreement();
        steps.completeAgreement(
          makeAgreedRunSummary({ ...props.agreed, agreementId, services }),
        );
      }}
    >
      Agree
    </button>
  );
}

/** Opens the window before anything was agreed to. */
function _openWindow(
  options: {
    services?: Partial<FindLocationsServices>;
    agreed?: Partial<AgreedRunSummary>;
  } = {},
) {
  const services = createFakeServices(options.services);
  const contextValue = createTestContextValue({ services });
  const { changeContext } = renderInFindLocationsContext(
    <PreviewWindow agreed={options.agreed ?? {}} />,
    contextValue,
  );
  return {
    services,
    changeContext: (overrides: Partial<FindLocationsContextValue>) => {
      changeContext({ ...contextValue, ...overrides });
    },
  };
}

function _press(name: string): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

/** Opens the preview by agreeing. */
function _openPreview(options: Parameters<typeof _openWindow>[0] = {}) {
  const opened = _openWindow(options);
  _press("Agree");
  return opened;
}

/** Searches that stay open until the test answers them by number. */
function _makeHeldSearches() {
  const searches: Array<
    PromiseWithResolvers<
      Awaited<ReturnType<FindLocationsServices["searchAddress"]>>
    >
  > = [];
  const searchAddress = vi.fn<FindLocationsServices["searchAddress"]>(() => {
    const search =
      Promise.withResolvers<
        Awaited<ReturnType<FindLocationsServices["searchAddress"]>>
      >();
    searches.push(search);
    return search.promise;
  });
  return {
    searches,
    searchAddress,
    getSignals: () => {
      return searchAddress.mock.calls.map(([{ signal }]) => {
        return signal;
      });
    },
  };
}

function _makeNumberedChains(count: number): GeocodeChain[] {
  return Array.from({ length: count }, (_item, index) => {
    return makeChain({ addressText: `Calle Falsa ${index + 1}` });
  });
}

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
    const { services } = _openPreview({ agreed: { language: "zh" } });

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
    _openPreview();

    expect(
      screen.getByRole("link", { name: "Powered by Geoapify" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "© OpenStreetMap contributors" }),
    ).toBeInTheDocument();
  });

  it("says when an example has no match, and shows no map without one", async () => {
    _openPreview({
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
    const { services } = _openPreview({
      agreed: { chains: _makeNumberedChains(6) },
    });

    expect(await screen.findAllByText("Exact address")).toHaveLength(5);
    expect(services.searchAddress).toHaveBeenCalledTimes(5);
  });

  it("looks up a text two examples share only once", async () => {
    const [first, second] = _makeNumberedChains(2);
    const { services } = _openPreview({
      agreed: { chains: [first!, { ...second!, levels: first!.levels }] },
    });

    expect(await screen.findAllByText("Exact address")).toHaveLength(2);
    expect(services.searchAddress).toHaveBeenCalledTimes(1);
  });

  it("does not send a text longer than the search takes, and says why", async () => {
    const [chain] = _makeNumberedChains(1);
    const makeChainOfLength = (length: number): GeocodeChain => {
      const text = "a".repeat(length);
      return {
        ...chain!,
        addressKey: text,
        levels: [{ level: 0, text: ` ${text} ` }],
      };
    };
    const { services } = _openPreview({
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
    const { services } = _openWindow();

    expect(services.searchAddress).not.toHaveBeenCalled();
  });

  it("sends nothing more on returning from the run, focus, or reconnecting", async () => {
    const { changeContext, services } = _openPreview();
    await screen.findAllByText("Exact address");

    _press("Next");
    _press("Back from the run");
    fireEvent.focus(window);
    fireEvent(window, new Event("online"));
    changeContext({});

    expect(screen.getAllByText("Exact address")).toHaveLength(2);
    expect(services.searchAddress).toHaveBeenCalledTimes(3);
  });

  it("looks up again after a new agreement", async () => {
    const { services } = _openPreview();
    await screen.findAllByText("Exact address");

    _press("Back");
    expect(services.searchAddress).toHaveBeenCalledTimes(3);
    _press("Agree");

    expect(await screen.findAllByText("Exact address")).toHaveLength(2);
    expect(services.searchAddress).toHaveBeenCalledTimes(6);
  });

  it("keeps no address in the query or mutation cache", async () => {
    _openPreview();
    await screen.findAllByText("Exact address");

    expect(TEST_QUERY_CLIENT.getQueryCache().getAll()).toEqual([]);
    expect(TEST_QUERY_CLIENT.getMutationCache().getAll()).toEqual([]);
  });
});

describe("when the agreement ends during the lookups", () => {
  it("stops the searches and ignores their late answers", async () => {
    const { getSignals, searchAddress, searches } = _makeHeldSearches();
    _openPreview({ services: { searchAddress } });
    expect(getSignals()).toHaveLength(3);

    _press("Back");
    expect(
      getSignals().every((signal) => {
        return signal?.aborted;
      }),
    ).toBe(true);
    _press("Agree");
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
    const { getSignals, searchAddress } = _makeHeldSearches();
    _openPreview({ services: { searchAddress } });

    cleanup();

    expect(
      getSignals().every((signal) => {
        return signal?.aborted;
      }),
    ).toBe(true);
  });

  it("asks for a new agreement once newer settings are saved elsewhere", async () => {
    const { getSignals, searchAddress } = _makeHeldSearches();
    const { changeContext } = _openPreview({ services: { searchAddress } });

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
    const { changeContext, services } = _openPreview();
    await screen.findAllByText("Exact address");
    changeContext({
      saved: makeSavedSettings({
        updatedAt: "2026-12-20T11:00:00.000001+00:00",
      }),
    });

    changeContext({ saved: null });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The address settings changed",
    );
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(services.searchAddress).toHaveBeenCalledTimes(3);
  });

  it("goes on while the settings read before the save are still shown", async () => {
    const { changeContext } = _openPreview();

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
    const { changeContext, services } = _openPreview();
    await screen.findAllByText("Exact address");
    const nextServices = createFakeServices();

    changeContext({ userId: "another person", services: nextServices });

    _expectEndedPreview();
    expect(services.searchAddress).toHaveBeenCalledTimes(3);
    expect(nextServices.searchAddress).not.toHaveBeenCalled();
  });

  it("stops the searches still open", () => {
    const { getSignals, searchAddress } = _makeHeldSearches();
    const { changeContext } = _openPreview({ services: { searchAddress } });

    changeContext({ services: createFakeServices() });

    _expectEndedPreview();
    expect(
      getSignals().every((signal) => {
        return signal?.aborted;
      }),
    ).toBe(true);
  });

  it("leaves the run page", async () => {
    const { changeContext } = _openPreview();
    await screen.findAllByText("Exact address");
    _press("Next");

    changeContext({ services: createFakeServices() });

    _expectEndedPreview();
  });

  it("looks up with the new session's calls after a new agreement", async () => {
    const { changeContext, services } = _openPreview();
    await screen.findAllByText("Exact address");
    const nextServices = createFakeServices();
    changeContext({ services: nextServices });

    _press("Back");
    _press("Agree");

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
      const { services } = _openPreview({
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
    const { services } = _openWindow();
    vi.mocked(services.searchAddress).mockRejectedValueOnce(
      new GeocodeRequestError(504),
    );

    _press("Agree");

    expect(
      await screen.findByText(
        "Could not be looked up right now. The run can still look it up.",
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Exact address")).toHaveLength(1);
    expect(screen.getByText("District or town")).toBeInTheDocument();
  });

  it("logs the statuses and no address", async () => {
    _openPreview({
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
    const { searchAddress } = _makeHeldSearches();
    _openPreview({ services: { searchAddress } });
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

describe("moving on", () => {
  it("goes back to the address choice, which ends the agreement", async () => {
    _openPreview();
    await screen.findAllByText("Exact address");

    _press("Back");

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Agree" })).toBeInTheDocument();
    });
  });
});
