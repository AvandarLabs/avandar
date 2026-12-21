import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GeocodeRequestError, SessionExpiredError } from "$/ServerApiClient";
import { act, fireEvent, render, screen, waitFor, within } from "@/test-utils";
import css from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchResults.module.css";
import { AddressSearchCooldownProvider } from "./AddressSearchCooldownProvider";

const mocks = vi.hoisted(() => {
  return { post: vi.fn() };
});
vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: mocks.post } };
});

const { AddressSearchField } =
  await import("@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchField");

const BIAS_BOX = { west: -74.1, south: 40.6, east: -73.8, north: 40.9 };
const CANDIDATE = {
  label: "350 West 46th Street, New York, NY 10036, United States of America",
  latitude: 40.7603,
  longitude: -73.9885,
  confidence: 0.95,
};

function _renderField(): ReturnType<typeof vi.fn> {
  const onPick = vi.fn();
  const scopeKey = expect.getState().currentTestName!;
  render(
    <AddressSearchCooldownProvider scopeKey={scopeKey}>
      <AddressSearchField
        getBiasBox={() => {
          return BIAS_BOX;
        }}
        onPick={onPick}
      />
    </AddressSearchCooldownProvider>,
  );
  return onPick;
}

function _type(text: string): void {
  fireEvent.change(screen.getByRole("textbox", { name: "Search an address" }), {
    target: { value: text },
  });
}

function _search(text: string): void {
  _type(text);
  fireEvent.keyDown(
    screen.getByRole("textbox", { name: "Search an address" }),
    {
      key: "Enter",
    },
  );
}

async function _advance(milliseconds: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}

async function _findCandidate(): Promise<HTMLElement> {
  return await screen.findByRole(
    "button",
    { name: CANDIDATE.label },
    { timeout: 2000 },
  );
}

describe("AddressSearchField", () => {
  beforeEach(() => {
    mocks.post.mockReset();
    mocks.post.mockResolvedValue({ candidates: [CANDIDATE] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("waits for a deliberate search", async () => {
    vi.useFakeTimers();
    _renderField();
    const input = screen.getByRole("textbox", { name: "Search an address" });
    fireEvent.paste(input, {
      clipboardData: {
        getData: () => {
          return "W 46th St";
        },
      },
    });
    // The DOM test environment does not perform the default paste insertion.
    _type("W 46th St");
    await _advance(1000);
    expect(mocks.post).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(mocks.post).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(false);
    expect(mocks.post).toHaveBeenCalledTimes(1);
    await _advance(0);
    expect(screen.getByRole("status")).toHaveTextContent("1 address found");
    expect(fireEvent.keyDown(input, { key: "Enter", repeat: true })).toBe(
      false,
    );
    expect(mocks.post).toHaveBeenCalledTimes(1);
  });

  it("searches the typed address with the map view as its bias", async () => {
    _renderField();
    _search("W 46th St");
    await _findCandidate();
    expect(mocks.post).toHaveBeenCalledWith({
      route: "geocode/search",
      body: { text: "W 46th St", biasBox: BIAS_BOX, lang: "en" },
      signal: expect.any(AbortSignal),
    });
  });

  it("credits OpenStreetMap under the results", async () => {
    _renderField();
    _search("W 46th St");
    await _findCandidate();
    expect(
      screen.getByRole("link", { name: "© OpenStreetMap contributors" }),
    ).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
  });

  it("credits Geoapify under the results", async () => {
    _renderField();
    _search("W 46th St");
    await _findCandidate();
    expect(
      screen.getByRole("link", { name: "Powered by Geoapify" }),
    ).toHaveAttribute("href", "https://www.geoapify.com/");
  });

  it("opens the credit links in a new tab without handing over the opener", async () => {
    _renderField();
    _search("W 46th St");
    await _findCandidate();
    ["© OpenStreetMap contributors", "Powered by Geoapify"].forEach((name) => {
      const link = screen.getByRole("link", { name });
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    });
  });

  it("lists the results as a list", async () => {
    _renderField();
    _search("W 46th St");
    await _findCandidate();
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(
      within(items[0]!).getByRole("button", { name: CANDIDATE.label }),
    ).toBeVisible();
  });

  it("shows each result's full address, wrapping instead of clipping", async () => {
    _renderField();
    _search("W 46th St");
    const result = await _findCandidate();
    expect(result).toHaveTextContent(CANDIDATE.label);
    expect(result).toHaveClass(css.addressSearchResult!);
  });

  it("announces how many addresses were found", async () => {
    _renderField();
    _search("W 46th St");
    await _findCandidate();
    expect(screen.getByRole("status")).toHaveTextContent("1 address found");
  });

  it("announces when no address matches", async () => {
    mocks.post.mockResolvedValue({ candidates: [] });
    _renderField();
    _search("Nowhere at all");
    await waitFor(
      () => {
        expect(screen.getByRole("status")).toHaveTextContent(
          "No addresses found",
        );
      },
      { timeout: 2000 },
    );
  });

  it("picks a result", async () => {
    const onPick = _renderField();
    _search("W 46th St");
    fireEvent.click(await _findCandidate());
    expect(onPick).toHaveBeenCalledWith(CANDIDATE);
  });

  it.each([2, 201])("rejects %i trimmed characters locally", (length) => {
    _renderField();
    _search(`  ${"A".repeat(length)}  `);
    expect(mocks.post).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("3 to 200 characters");
    const input = screen.getByRole("textbox", { name: "Search an address" });
    expect(input).toHaveAttribute("aria-invalid", "true");
    _type("Valid address");
    expect(input).not.toHaveAttribute("aria-invalid", "true");
  });

  it.each([3, 200])(
    "accepts %i trimmed characters without replacing the typed input",
    async (length) => {
      const text = `  ${"A".repeat(length)}  `;
      _renderField();
      _search(text);
      await _findCandidate();
      expect(mocks.post.mock.calls[0]?.[0].body.text).toBe(text.trim());
      expect(
        screen.getByRole("textbox", { name: "Search an address" }),
      ).toHaveValue(text);
    },
  );

  it("does not submit twice while a search is pending", () => {
    mocks.post.mockReturnValue(new Promise(() => {}));
    _renderField();
    _type("W 46th St");
    const button = screen.getByRole("button", { name: "Search" });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.keyDown(
      screen.getByRole("textbox", { name: "Search an address" }),
      { key: "Enter" },
    );
    expect(mocks.post).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();
  });

  it.each([
    { status: 400, message: "Check the address", hasRetry: false },
    { status: 401, message: "Sign in again", hasRetry: false },
    { status: 403, message: "permission", hasRetry: false },
    { status: 502, message: "couldn’t reach address search", hasRetry: true },
    { status: 503, message: "couldn’t reach address search", hasRetry: true },
    { status: 0, message: "couldn’t reach address search", hasRetry: true },
  ])(
    "shows guidance for HTTP $status",
    async ({ status, message, hasRetry }) => {
      mocks.post.mockRejectedValue(new GeocodeRequestError(status));
      _renderField();
      _search("W 46th St");
      await waitFor(() => {
        expect(screen.getByRole("status")).toHaveTextContent(message);
      });
      expect(Boolean(screen.queryByRole("button", { name: "Try again" }))).toBe(
        hasRetry,
      );
    },
  );

  it("shows sign-in guidance for an expired session", async () => {
    mocks.post.mockRejectedValue(new SessionExpiredError("geocode/search"));
    _renderField();
    _search("W 46th St");
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Sign in again");
    });
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it.each([
    { retryAfter: undefined, delayMs: 5000 },
    { retryAfter: 15, delayMs: 15000 },
  ])(
    "blocks both submit actions for the $delayMs ms rate-limit cooldown",
    async ({ retryAfter, delayMs }) => {
      vi.useFakeTimers();
      mocks.post.mockRejectedValueOnce(
        new GeocodeRequestError(429, retryAfter),
      );
      _renderField();
      _search("W 46th St");
      await _advance(0);
      const search = screen.getByRole("button", {
        name: "Search",
      });
      const retry = screen.getByRole("button", { name: "Try again" });
      expect(search).toBeDisabled();
      expect(retry).toBeDisabled();
      await _advance(delayMs - 1);
      fireEvent.keyDown(
        screen.getByRole("textbox", { name: "Search an address" }),
        { key: "Enter" },
      );
      expect(mocks.post).toHaveBeenCalledTimes(1);
      await _advance(1);
      expect(search).toBeEnabled();
      expect(retry).toBeEnabled();
      expect(screen.getByRole("status")).toHaveTextContent("try again now");
      fireEvent.click(retry);
      await _advance(0);
      expect(mocks.post).toHaveBeenCalledTimes(2);
      expect(
        screen.getByRole("button", { name: CANDIDATE.label }),
      ).toBeVisible();
    },
  );

  it("does not bypass a very long provider cooldown by editing", async () => {
    vi.useFakeTimers();
    mocks.post.mockRejectedValueOnce(new GeocodeRequestError(429, 3_000_000));
    _renderField();
    _search("W 46th St");
    await _advance(0);
    _type("New address");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Too many searches");
    await _advance(2_147_483_648);
    _search("Another address");
    expect(mocks.post).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Search" })).toBeDisabled();
    await _advance(3_000_000_000 - 2_147_483_648);
    expect(screen.getByRole("status")).toHaveTextContent("try again now");
    expect(screen.getByRole("button", { name: "Search" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(mocks.post).toHaveBeenCalledTimes(1);
  });

  it("skips requests offline and never resubmits on reconnect", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      _renderField();
      _search("W 46th St");
      expect(screen.getByRole("status")).toHaveTextContent("Connect to search");
      expect(mocks.post).not.toHaveBeenCalled();
      online.mockReturnValue(true);
      fireEvent(window, new Event("online"));
      expect(mocks.post).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      await _findCandidate();
      expect(mocks.post).toHaveBeenCalledTimes(1);
    } finally {
      online.mockRestore();
    }
  });

  it("ignores a disconnected search's late response", async () => {
    let resolveRequest!: (value: { candidates: [typeof CANDIDATE] }) => void;
    mocks.post.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }),
    );
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    try {
      _renderField();
      _search("W 46th St");
      online.mockReturnValue(false);
      fireEvent(window, new Event("offline"));
      expect(mocks.post.mock.calls[0]?.[0].signal.aborted).toBe(true);
      expect(screen.getByRole("status")).toHaveTextContent("Connect to search");
      online.mockReturnValue(true);
      fireEvent(window, new Event("online"));
      await act(async () => {
        resolveRequest({ candidates: [CANDIDATE] });
      });
      expect(screen.queryByText(CANDIDATE.label)).toBeNull();
      expect(mocks.post).toHaveBeenCalledTimes(1);
    } finally {
      online.mockRestore();
    }
  });

  it("aborts at the 30-second deadline and ignores a late response", async () => {
    vi.useFakeTimers();
    let resolveRequest!: (value: { candidates: [typeof CANDIDATE] }) => void;
    mocks.post.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }),
    );
    _renderField();
    _search("W 46th St");
    const signal = mocks.post.mock.calls[0]?.[0].signal as AbortSignal;
    await _advance(29999);
    expect(signal.aborted).toBe(false);
    await _advance(1);
    expect(signal.aborted).toBe(true);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Search took too long",
    );
    await act(async () => {
      resolveRequest({ candidates: [CANDIDATE] });
    });
    expect(screen.queryByText(CANDIDATE.label)).toBeNull();
  });

  it("warns that the search is for public places, not home addresses", () => {
    _renderField();
    expect(
      screen.getByText(/never type a person's home address/),
    ).toBeVisible();
  });
});
