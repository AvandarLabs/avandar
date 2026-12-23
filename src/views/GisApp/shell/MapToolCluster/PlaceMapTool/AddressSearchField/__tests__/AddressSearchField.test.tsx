import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GeocodeRequestError, SessionExpiredError } from "$/ServerApiClient";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import {
  advanceSearchTimers,
  BIAS_BOX,
  CANDIDATE,
  findCandidate,
  mocks,
  renderField,
  resetAddressFieldMocks,
  searchAddress,
  typeAddress,
} from "./AddressSearchFieldTestFixtures";

/**
 * Presses Enter the way a browser does. The test DOM does not turn a keydown
 * into a click, so this clicks the button unless the keydown was canceled.
 */
function _pressEnter(
  button: HTMLElement,
  { repeat }: { repeat: boolean },
): void {
  if (fireEvent.keyDown(button, { key: "Enter", repeat })) {
    fireEvent.click(button);
  }
}

describe("AddressSearchField", () => {
  beforeEach(resetAddressFieldMocks);

  afterEach(() => {
    vi.useRealTimers();
  });

  it("waits for a deliberate search", async () => {
    vi.useFakeTimers();
    renderField();
    const input = screen.getByRole("textbox", { name: "Search an address" });
    fireEvent.paste(input, {
      clipboardData: {
        getData: () => {
          return "W 46th St";
        },
      },
    });
    // The DOM test environment does not perform the default paste insertion.
    typeAddress("W 46th St");
    await advanceSearchTimers(1000);
    expect(mocks.post).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(mocks.post).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(false);
    expect(mocks.post).toHaveBeenCalledTimes(1);
    await advanceSearchTimers(0);
    expect(screen.getByRole("status")).toHaveTextContent("1 address found");
    expect(fireEvent.keyDown(input, { key: "Enter", repeat: true })).toBe(
      false,
    );
    expect(mocks.post).toHaveBeenCalledTimes(1);
  });

  it("searches the typed address with the map view as its bias", async () => {
    renderField();
    searchAddress("W 46th St");
    await findCandidate();
    expect(mocks.post).toHaveBeenCalledWith({
      route: "geocode/search",
      body: { text: "W 46th St", biasBox: BIAS_BOX, lang: "en" },
      signal: expect.any(AbortSignal),
    });
  });

  it.each([
    {
      name: "© OpenStreetMap contributors",
      href: "https://www.openstreetmap.org/copyright",
    },
    { name: "Powered by Geoapify", href: "https://www.geoapify.com/" },
  ])("credits $name with a safe external link", async ({ name, href }) => {
    renderField();
    searchAddress("W 46th St");
    await findCandidate();
    const link = screen.getByRole("link", { name });
    expect(link).toHaveAttribute("href", href);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("announces when no address matches", async () => {
    mocks.post.mockResolvedValue({ candidates: [] });
    renderField();
    searchAddress("Nowhere at all");
    await waitFor(
      () => {
        expect(screen.getByRole("status")).toHaveTextContent(
          "No addresses found",
        );
      },
      { timeout: 2000 },
    );
  });

  it.each([2, 201])("rejects %i trimmed characters locally", (length) => {
    renderField();
    searchAddress(`  ${"A".repeat(length)}  `);
    expect(mocks.post).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("3 to 200 characters");
    const input = screen.getByRole("textbox", { name: "Search an address" });
    expect(input).toHaveAttribute("aria-invalid", "true");
    typeAddress("Valid address");
    expect(input).not.toHaveAttribute("aria-invalid", "true");
  });

  it.each([3, 200])(
    "accepts %i trimmed characters without replacing the typed input",
    async (length) => {
      const text = `  ${"A".repeat(length)}  `;
      renderField();
      searchAddress(text);
      await findCandidate();
      expect(mocks.post.mock.calls[0]?.[0].body.text).toBe(text.trim());
      expect(
        screen.getByRole("textbox", { name: "Search an address" }),
      ).toHaveValue(text);
    },
  );

  it("does not submit twice while a search is pending", () => {
    mocks.post.mockReturnValue(new Promise(() => {}));
    renderField();
    typeAddress("W 46th St");
    const button = screen.getByRole("button", { name: "Search" });
    button.focus();
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.keyDown(
      screen.getByRole("textbox", { name: "Search an address" }),
      { key: "Enter" },
    );
    expect(mocks.post).toHaveBeenCalledTimes(1);
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toBeEnabled();
    expect(button).toHaveFocus();
  });

  it("does not search again while Enter is held on Search", () => {
    renderField();
    typeAddress("W 46th St");
    const button = screen.getByRole("button", { name: "Search" });
    expect(fireEvent.keyDown(button, { key: "Enter" })).toBe(true);
    expect(fireEvent.keyDown(button, { key: "Enter", repeat: true })).toBe(
      false,
    );
  });

  it("moves focus from Try again to Search when the retry starts", async () => {
    mocks.post.mockRejectedValueOnce(new GeocodeRequestError(504));
    renderField();
    searchAddress("W 46th St");
    const retry = await screen.findByRole("button", { name: "Try again" });
    mocks.post.mockReturnValue(new Promise(() => {}));
    retry.focus();
    fireEvent.click(retry);
    expect(retry).not.toBeInTheDocument();
    const search = screen.getByRole("button", { name: "Search" });
    expect(search).toHaveFocus();
    fireEvent.click(search);
    expect(mocks.post).toHaveBeenCalledTimes(2);
  });

  it("leaves focus in the address when Try again is activated without focus", async () => {
    mocks.post.mockRejectedValueOnce(new GeocodeRequestError(504));
    renderField();
    searchAddress("W 46th St");
    const retry = await screen.findByRole("button", { name: "Try again" });
    const input = screen.getByRole("textbox", { name: "Search an address" });
    input.focus();
    fireEvent.click(retry);
    await findCandidate();
    expect(input).toHaveFocus();
    expect(mocks.post).toHaveBeenCalledTimes(2);
  });

  it("keeps focus on Try again when an offline retry sends nothing", () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      renderField();
      searchAddress("W 46th St");
      const retry = screen.getByRole("button", { name: "Try again" });
      retry.focus();
      fireEvent.click(retry);
      expect(retry).toHaveFocus();
      expect(mocks.post).not.toHaveBeenCalled();
    } finally {
      online.mockRestore();
    }
  });

  it("does not retry after reconnecting while Enter is held on Try again", () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    mocks.post.mockReturnValue(new Promise(() => {}));
    try {
      renderField();
      searchAddress("W 46th St");
      const retry = screen.getByRole("button", { name: "Try again" });
      retry.focus();
      _pressEnter(retry, { repeat: false });
      expect(mocks.post).not.toHaveBeenCalled();
      expect(retry).toHaveFocus();
      _pressEnter(retry, { repeat: true });
      expect(mocks.post).not.toHaveBeenCalled();
      expect(retry).toHaveFocus();

      online.mockReturnValue(true);
      fireEvent(window, new Event("online"));
      expect(mocks.post).not.toHaveBeenCalled();
      // A keydown alone never activates the button in the test DOM.
      fireEvent.keyDown(retry, { key: "Enter" });
      expect(mocks.post).not.toHaveBeenCalled();
      _pressEnter(retry, { repeat: true });
      expect(mocks.post).not.toHaveBeenCalled();
      expect(retry).toHaveFocus();

      _pressEnter(retry, { repeat: false });
      expect(mocks.post).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("button", { name: "Search" })).toHaveFocus();
    } finally {
      online.mockRestore();
    }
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
      renderField();
      searchAddress("W 46th St");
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
    renderField();
    searchAddress("W 46th St");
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
      renderField();
      searchAddress("W 46th St");
      await advanceSearchTimers(0);
      const search = screen.getByRole("button", {
        name: "Search",
      });
      const retry = screen.getByRole("button", { name: "Try again" });
      expect(search).toHaveAttribute("aria-disabled", "true");
      expect(retry).toBeDisabled();
      search.focus();
      fireEvent.click(search);
      expect(search).toHaveFocus();
      await advanceSearchTimers(delayMs - 1);
      fireEvent.keyDown(
        screen.getByRole("textbox", { name: "Search an address" }),
        { key: "Enter" },
      );
      expect(mocks.post).toHaveBeenCalledTimes(1);
      await advanceSearchTimers(1);
      expect(search).not.toHaveAttribute("aria-disabled");
      expect(retry).toBeEnabled();
      expect(screen.getByRole("status")).toHaveTextContent("try again now");
      fireEvent.click(retry);
      await advanceSearchTimers(0);
      expect(mocks.post).toHaveBeenCalledTimes(2);
      expect(
        screen.getByRole("button", { name: CANDIDATE.label }),
      ).toBeVisible();
    },
  );

  it("does not bypass a very long provider cooldown by editing", async () => {
    vi.useFakeTimers();
    mocks.post.mockRejectedValueOnce(new GeocodeRequestError(429, 3_000_000));
    renderField();
    searchAddress("W 46th St");
    await advanceSearchTimers(0);
    typeAddress("New address");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Too many searches");
    await advanceSearchTimers(2_147_483_648);
    searchAddress("Another address");
    expect(mocks.post).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Search" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await advanceSearchTimers(3_000_000_000 - 2_147_483_648);
    expect(screen.getByRole("status")).toHaveTextContent("try again now");
    expect(screen.getByRole("button", { name: "Search" })).not.toHaveAttribute(
      "aria-disabled",
    );
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(mocks.post).toHaveBeenCalledTimes(1);
  });

  it("skips requests offline and never resubmits on reconnect", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      renderField();
      searchAddress("W 46th St");
      expect(screen.getByRole("status")).toHaveTextContent("Connect to search");
      expect(mocks.post).not.toHaveBeenCalled();
      online.mockReturnValue(true);
      fireEvent(window, new Event("online"));
      expect(mocks.post).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      await findCandidate();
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
      renderField();
      searchAddress("W 46th St");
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
    renderField();
    searchAddress("W 46th St");
    const signal: AbortSignal = mocks.post.mock.calls[0]?.[0].signal;
    await advanceSearchTimers(29999);
    expect(signal.aborted).toBe(false);
    await advanceSearchTimers(1);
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
    renderField();
    expect(
      screen.getByText(/never type a person's home address/),
    ).toBeVisible();
  });
});
