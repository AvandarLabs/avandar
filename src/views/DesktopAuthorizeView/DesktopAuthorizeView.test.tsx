// Covers the page through its route, because the route decides what the page
// shows: it reads the browser's session and the time of the first visit.
import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
} from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route as DesktopAuthorizeRoute } from "@/routes/desktop-authorize";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@/test-utils";
import { Logger } from "@/utils/Logger";

const AUTHORIZE_PATH = "/desktop-authorize?authorization_id=abc123";
const RETURN_LINK = "avandar-test://auth?code=c&state=s";
const ENDED_TITLE = "This sign-in request has ended";
const MINUTE_MS = 60_000;

const supabaseAuth = vi.hoisted(() => {
  return {
    getSession: vi.fn(),
    signOut: vi.fn(),
    oauth: {
      getAuthorizationDetails: vi.fn(),
      approveAuthorization: vi.fn(),
    },
  };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { auth: supabaseAuth };
      },
    },
  };
});

function _setSession(email: string | undefined): void {
  supabaseAuth.getSession.mockResolvedValue({
    data: {
      session:
        email === undefined ? null : { user: { id: `id-of-${email}`, email } },
    },
    error: null,
  });
}

/** Opens `path` as a page load in this tab does. */
function _renderAuthorizePage(path: string = AUTHORIZE_PATH): void {
  const rootRoute = createRootRoute();
  const authorizeRoute = createRoute({
    ...DesktopAuthorizeRoute.options,
    getParentRoute: () => {
      return rootRoute;
    },
    path: "/desktop-authorize",
  });
  const signInRoute = createRoute({
    getParentRoute: () => {
      return rootRoute;
    },
    path: "/signin",
    component: function SignInStub() {
      const search: Readonly<{ redirect?: string }> = signInRoute.useSearch();
      return <p>Sign-in page for {search.redirect}</p>;
    },
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([authorizeRoute, signInRoute]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

function _findContinueButton(): Promise<HTMLElement> {
  return screen.findByRole("button", { name: "Continue" });
}

async function _continue(): Promise<void> {
  fireEvent.click(await _findContinueButton());
}

/** Lets the clock and the page's own timer go on. */
function _passTime(durationMs: number): void {
  act(() => {
    vi.advanceTimersByTime(durationMs);
  });
}

async function _expectEnded(): Promise<void> {
  expect(
    await screen.findByRole("heading", { name: ENDED_TITLE }),
  ).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent(ENDED_TITLE);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Open Avandar" }),
  ).not.toBeInTheDocument();
}

describe("DesktopAuthorizeView", () => {
  const openAddress = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    sessionStorage.clear();
    // The test environment waits with timers of its own, so only the clock and
    // the page's timer are replaced.
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.spyOn(window.location, "assign").mockImplementation(openAddress);
    vi.spyOn(Logger, "error").mockImplementation(() => {});
    _setSession("person@example.com");
    supabaseAuth.signOut.mockResolvedValue({ error: null });
    supabaseAuth.oauth.getAuthorizationDetails.mockResolvedValue({
      data: { authorization_id: "abc123" },
      error: null,
    });
    supabaseAuth.oauth.approveAuthorization.mockResolvedValue({
      data: { redirect_url: RETURN_LINK },
      error: null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("asks the server for nothing before the person continues", async () => {
    _renderAuthorizePage();
    await _findContinueButton();
    expect(supabaseAuth.oauth.getAuthorizationDetails).not.toHaveBeenCalled();

    await _continue();

    await waitFor(() => {
      expect(openAddress).toHaveBeenCalled();
    });
    expect(supabaseAuth.oauth.getAuthorizationDetails).toHaveBeenCalledTimes(1);
  });

  it("names the account of the browser's own session", async () => {
    _renderAuthorizePage();

    expect(await screen.findByText("person@example.com")).toBeInTheDocument();
  });

  it("names the new account and approves nothing after a switch of accounts", async () => {
    _renderAuthorizePage();
    await _findContinueButton();
    _setSession("other@example.com");

    await _continue();

    expect(await screen.findByText("other@example.com")).toBeInTheDocument();
    expect(supabaseAuth.oauth.getAuthorizationDetails).not.toHaveBeenCalled();
    expect(openAddress).not.toHaveBeenCalled();
  });

  it("sends a person without a session to sign in and keeps the request", async () => {
    _setSession(undefined);

    _renderAuthorizePage();

    expect(
      await screen.findByText(`Sign-in page for ${AUTHORIZE_PATH}`),
    ).toBeInTheDocument();
  });

  it("opens the app after Continue", async () => {
    _renderAuthorizePage();

    await _continue();

    await waitFor(() => {
      expect(openAddress).toHaveBeenCalledExactlyOnceWith(RETURN_LINK);
    });
  });

  it("keeps a focused button that opens the app again", async () => {
    _renderAuthorizePage();

    await _continue();

    const openButton = await screen.findByRole("link", {
      name: "Open Avandar",
    });
    expect(openButton).toHaveAttribute("href", RETURN_LINK);
    expect(openButton).toHaveFocus();
  });

  it.each([
    "https://example.com/?code=c&state=s",
    "avandar-other://auth?code=c&state=s",
    "avandar://other?code=c&state=s",
    "avandar://auth.example.com?code=c&state=s",
    "avandar://auth:80?code=c&state=s",
    "avandar://person@auth?code=c&state=s",
    "avandar://auth/more?code=c&state=s",
    "avandar://auth?code=c&state=s#part",
    "avandar://auth?code=c",
    "avandar://auth?code=&state=s",
    "avandar://auth?code,state=x",
    "avandar://auth?code=c&state=s&state=s",
    "avandar://auth?code=c&state=s&next=x",
    "javascript:alert(1)//avandar://auth?code=c&state=s",
  ])("does not open the address %s", async (address) => {
    supabaseAuth.oauth.getAuthorizationDetails.mockResolvedValue({
      data: { redirect_url: address },
      error: null,
    });
    _renderAuthorizePage();

    await _continue();

    await _expectEnded();
    expect(openAddress).not.toHaveBeenCalled();
  });

  it.each([
    "avandar://auth?code=c&state=s",
    "avandar-dev://auth?state=s&code=c",
    "avandar-test://auth?code=c&state=s",
  ])("opens the address %s", async (address) => {
    supabaseAuth.oauth.getAuthorizationDetails.mockResolvedValue({
      data: { redirect_url: address },
      error: null,
    });
    _renderAuthorizePage();

    await _continue();

    await waitFor(() => {
      expect(openAddress).toHaveBeenCalledExactlyOnceWith(address);
    });
  });

  it.each([
    ["getAuthorizationDetails", "oauth_authorization_not_found"],
    ["getAuthorizationDetails", "validation_failed"],
    ["approveAuthorization", "oauth_authorization_not_found"],
    ["approveAuthorization", "validation_failed"],
  ] as const)(
    "says to start again when %s answers %s",
    async (operation, code) => {
      const error = new AuthApiError("The server's own words", 400, code);
      supabaseAuth.oauth[operation].mockResolvedValue({ data: null, error });
      _renderAuthorizePage();

      await _continue();

      await _expectEnded();
      expect(Logger.error).toHaveBeenCalledWith(error, expect.anything());
    },
  );

  it("ends 10 minutes after the page opened, before Continue", async () => {
    _renderAuthorizePage();
    await _findContinueButton();

    _passTime(10 * MINUTE_MS - 1000);
    expect(await _findContinueButton()).toBeEnabled();
    _passTime(1000);

    await _expectEnded();
  });

  it("ends 10 minutes after the page opened, after Continue", async () => {
    _renderAuthorizePage();
    await _continue();
    await screen.findByRole("link", { name: "Open Avandar" });

    _passTime(10 * MINUTE_MS);

    await _expectEnded();
  });

  it("counts from before the person signed in", async () => {
    _setSession(undefined);
    _renderAuthorizePage();
    await screen.findByText(/^Sign-in page/);
    cleanup();
    _passTime(9 * MINUTE_MS);
    _setSession("person@example.com");

    _renderAuthorizePage();
    await _findContinueButton();
    _passTime(MINUTE_MS);

    await _expectEnded();
  });

  it("gives another request its own 10 minutes", async () => {
    _renderAuthorizePage();
    await _findContinueButton();
    cleanup();
    _passTime(10 * MINUTE_MS);

    _renderAuthorizePage("/desktop-authorize?authorization_id=def456");

    expect(await _findContinueButton()).toBeEnabled();
  });

  it("does not open the app when the answer comes after the end", async () => {
    let answer: (value: unknown) => void = () => {};
    supabaseAuth.oauth.getAuthorizationDetails.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    _renderAuthorizePage();
    await _continue();
    _passTime(10 * MINUTE_MS);

    await act(async () => {
      answer({ data: { redirect_url: RETURN_LINK }, error: null });
    });

    await _expectEnded();
    expect(openAddress).not.toHaveBeenCalled();
  });

  it.each([
    [
      "a lost connection",
      new AuthRetryableFetchError("Failed to fetch", 0),
      "Avandar could not be reached. Check your internet connection, then select Continue again.",
    ],
    [
      "an ended browser session",
      new AuthSessionMissingError(),
      "You are no longer signed in to this browser. Select Use another account, then sign in again.",
    ],
    [
      "an unknown failure",
      new AuthRetryableFetchError("The server's own words", 500),
      "Avandar could not continue to the app. Select Continue again in a moment. If that does not help, start again from the app.",
    ],
  ])("explains %s and keeps Continue", async (_name, error, message) => {
    supabaseAuth.oauth.getAuthorizationDetails.mockResolvedValue({
      data: null,
      error,
    });
    _renderAuthorizePage();

    await _continue();

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(await _findContinueButton()).toBeEnabled();
    expect(Logger.error).toHaveBeenCalledWith(error, expect.anything());
  });

  it("signs out of this browser only for another account, and keeps the request", async () => {
    supabaseAuth.signOut.mockImplementation(async () => {
      _setSession(undefined);
      return { error: null };
    });
    _renderAuthorizePage();

    fireEvent.click(
      await screen.findByRole("button", { name: "Use another account" }),
    );

    expect(
      await screen.findByText(`Sign-in page for ${AUTHORIZE_PATH}`),
    ).toBeInTheDocument();
    expect(supabaseAuth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(supabaseAuth.oauth.getAuthorizationDetails).not.toHaveBeenCalled();
  });

  it("goes on to sign in when only the server did not answer the sign-out", async () => {
    supabaseAuth.signOut.mockImplementation(async () => {
      _setSession(undefined);
      return { error: new AuthRetryableFetchError("Failed to fetch", 0) };
    });
    _renderAuthorizePage();

    fireEvent.click(
      await screen.findByRole("button", { name: "Use another account" }),
    );

    expect(
      await screen.findByText(`Sign-in page for ${AUTHORIZE_PATH}`),
    ).toBeInTheDocument();
  });

  it("keeps Continue disabled from the sign-out until the sign-in page", async () => {
    let answer: (value: unknown) => void = () => {};
    _renderAuthorizePage();
    const continueButton = await _findContinueButton();
    supabaseAuth.getSession.mockClear();
    supabaseAuth.getSession.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Use another account" }),
    );
    await act(async () => {
      await vi.waitFor(() => {
        expect(supabaseAuth.getSession).toHaveBeenCalled();
      });
      // The page would show the end of the sign-out a moment later.
      await new Promise((resolve) => {
        setTimeout(resolve, 20);
      });
    });
    expect(continueButton).toBeDisabled();

    await act(async () => {
      answer({ data: { session: null }, error: null });
    });
    expect(await screen.findByText(/^Sign-in page/)).toBeInTheDocument();
  });

  it("explains a sign-out that did not work", async () => {
    supabaseAuth.signOut.mockResolvedValue({
      error: new AuthRetryableFetchError("Failed to fetch", 0),
    });
    _renderAuthorizePage();

    fireEvent.click(
      await screen.findByRole("button", { name: "Use another account" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You are still signed in to this browser. Check your internet connection, then select Use another account again.",
    );
  });

  it.each([
    "/desktop-authorize",
    "/desktop-authorize?authorization_id=../user",
  ])("asks for a new start at %s, also without a session", async (path) => {
    _setSession(undefined);

    _renderAuthorizePage(path);

    await _expectEnded();
  });
});
