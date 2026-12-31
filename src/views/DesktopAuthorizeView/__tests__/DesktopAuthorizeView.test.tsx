// Covers the page through its route, because the route decides what the page
// shows: it reads the browser's session and the time of the first visit.
import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
} from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import {
  findContinueButton,
  selectContinue,
  passTime,
  expectEnded,
  renderAuthorizePage,
  AUTHORIZE_PATH,
} from "@/views/DesktopAuthorizeView/__tests__/DesktopAuthorizeView.testHelpers";

const RETURN_LINK = "avandar-test://auth?code=c&state=s";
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
    renderAuthorizePage();
    await findContinueButton();
    expect(supabaseAuth.oauth.getAuthorizationDetails).not.toHaveBeenCalled();

    await selectContinue();

    await waitFor(() => {
      expect(openAddress).toHaveBeenCalled();
    });
    expect(supabaseAuth.oauth.getAuthorizationDetails).toHaveBeenCalledTimes(1);
  });

  it("names the account of the browser's own session", async () => {
    renderAuthorizePage();

    expect(await screen.findByText("person@example.com")).toBeInTheDocument();
  });

  it("names the new account and approves nothing after a switch of accounts", async () => {
    renderAuthorizePage();
    await findContinueButton();
    _setSession("other@example.com");

    await selectContinue();

    expect(await screen.findByText("other@example.com")).toBeInTheDocument();
    expect(supabaseAuth.oauth.getAuthorizationDetails).not.toHaveBeenCalled();
    expect(openAddress).not.toHaveBeenCalled();
  });

  it("sends a person without a session to sign in and keeps the request", async () => {
    _setSession(undefined);

    renderAuthorizePage();

    expect(
      await screen.findByText(`Sign-in page for ${AUTHORIZE_PATH}`),
    ).toBeInTheDocument();
  });

  it("opens the app after Continue", async () => {
    renderAuthorizePage();

    await selectContinue();

    await waitFor(() => {
      expect(openAddress).toHaveBeenCalledExactlyOnceWith(RETURN_LINK);
    });
  });

  it("keeps a focused button that opens the app again", async () => {
    renderAuthorizePage();

    await selectContinue();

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
    renderAuthorizePage();

    await selectContinue();

    await expectEnded();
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
    renderAuthorizePage();

    await selectContinue();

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
      renderAuthorizePage();

      await selectContinue();

      await expectEnded();
      expect(Logger.error).toHaveBeenCalledWith(error, expect.anything());
    },
  );

  it("ends 10 minutes after the page opened, before Continue", async () => {
    renderAuthorizePage();
    await findContinueButton();

    passTime(10 * MINUTE_MS - 1000);
    expect(await findContinueButton()).toBeEnabled();
    passTime(1000);

    await expectEnded();
  });

  it("ends 10 minutes after the page opened, after Continue", async () => {
    renderAuthorizePage();
    await selectContinue();
    await screen.findByRole("link", { name: "Open Avandar" });

    passTime(10 * MINUTE_MS);

    await expectEnded();
  });

  it("counts from before the person signed in", async () => {
    _setSession(undefined);
    renderAuthorizePage();
    await screen.findByText(/^Sign-in page/);
    cleanup();
    passTime(9 * MINUTE_MS);
    _setSession("person@example.com");

    renderAuthorizePage();
    await findContinueButton();
    passTime(MINUTE_MS);

    await expectEnded();
  });

  it("gives another request its own 10 minutes", async () => {
    renderAuthorizePage();
    await findContinueButton();
    cleanup();
    passTime(10 * MINUTE_MS);

    renderAuthorizePage("/desktop-authorize?authorization_id=def456");

    expect(await findContinueButton()).toBeEnabled();
  });

  it("does not open the app when the answer comes after the end", async () => {
    let answer: (value: unknown) => void = () => {};
    supabaseAuth.oauth.getAuthorizationDetails.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    renderAuthorizePage();
    await selectContinue();
    passTime(10 * MINUTE_MS);

    await act(async () => {
      answer({ data: { redirect_url: RETURN_LINK }, error: null });
    });

    await expectEnded();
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
    renderAuthorizePage();

    await selectContinue();

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(await findContinueButton()).toBeEnabled();
    expect(Logger.error).toHaveBeenCalledWith(error, expect.anything());
  });

  it("signs out of this browser only for another account, and keeps the request", async () => {
    supabaseAuth.signOut.mockImplementation(async () => {
      _setSession(undefined);
      return { error: null };
    });
    renderAuthorizePage();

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
    renderAuthorizePage();

    fireEvent.click(
      await screen.findByRole("button", { name: "Use another account" }),
    );

    expect(
      await screen.findByText(`Sign-in page for ${AUTHORIZE_PATH}`),
    ).toBeInTheDocument();
  });

  it("keeps Continue disabled from the sign-out until the sign-in page", async () => {
    let answer: (value: unknown) => void = () => {};
    renderAuthorizePage();
    const continueButton = await findContinueButton();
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
    renderAuthorizePage();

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

    renderAuthorizePage(path);

    await expectEnded();
  });
});
