import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import {
  approveDesktopAuthorization,
  registerUser,
  requestPasswordResetEmail,
  signInWithPassword,
  signOutUser,
} from "./authClientHelpers";
import type {
  AuthProvider,
  Session as PlatformSession,
} from "$/platform/types/AuthProvider.types";
import type { PlatformImpls } from "@/config/platform/PlatformProvider/PlatformProvider";

const supabaseAuth = vi.hoisted(() => {
  return {
    getSession: vi.fn(),
    signUp: vi.fn(),
    signInWithPassword: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    signOut: vi.fn(),
    oauth: {
      getAuthorizationDetails: vi.fn(),
      approveAuthorization: vi.fn(),
    },
  };
});

const DESKTOP_AUTHORIZE_PATH = "/desktop-authorize?authorization_id=abc123";
const RETURN_LINK = "avandar://auth?code=c&state=s";
const DESKTOP_REQUEST = { authorizationId: "abc123", userId: "user-1" };

/** Switches the helpers between the web and the desktop shell per test. */
const platformState = vi.hoisted(() => {
  return { isDesktop: false };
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

vi.mock("$/platform/isDesktop", () => {
  return {
    isDesktop: () => {
      return platformState.isDesktop;
    },
  };
});

describe("authClientHelpers on the web", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    // The value may or may not end in a slash.
    vi.stubEnv("VITE_APP_URL", "https://app.example.com/");
    platformState.isDesktop = false;
    supabaseAuth.getSession.mockResolvedValue({
      data: { session: { user: { id: "user-1" } } },
      error: null,
    });
    supabaseAuth.signUp.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
    supabaseAuth.signInWithPassword.mockResolvedValue({
      data: { user: { id: "user-1" }, session: {} },
      error: null,
    });
    supabaseAuth.resetPasswordForEmail.mockResolvedValue({ error: null });
    supabaseAuth.signOut.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends the captcha token with a registration", async () => {
    await registerUser({
      email: "person@example.com",
      password: "a-password",
      captchaToken: "token-1",
    });

    expect(supabaseAuth.signUp).toHaveBeenCalledWith({
      email: "person@example.com",
      password: "a-password",
      options: { captchaToken: "token-1" },
    });
  });

  it("sends the captcha token with a password sign-in", async () => {
    await signInWithPassword(
      {
        email: "person@example.com",
        password: "a-password",
        captchaToken: "token-1",
      },
      { isManuallySignedOut: false },
    );

    expect(supabaseAuth.signInWithPassword).toHaveBeenCalledWith({
      email: "person@example.com",
      password: "a-password",
      options: { captchaToken: "token-1" },
    });
  });

  it("sends the captcha token with a password reset request", async () => {
    await requestPasswordResetEmail({
      email: "person@example.com",
      captchaToken: "token-1",
    });

    expect(supabaseAuth.resetPasswordForEmail).toHaveBeenCalledWith(
      "person@example.com",
      {
        redirectTo: "https://app.example.com/update-password",
        captchaToken: "token-1",
      },
    );
  });

  it("returns a password reset to the desktop sign-in after the new password", async () => {
    await requestPasswordResetEmail({
      email: "person@example.com",
      desktopAuthorizePath: DESKTOP_AUTHORIZE_PATH,
    });

    expect(supabaseAuth.resetPasswordForEmail).toHaveBeenCalledWith(
      "person@example.com",
      {
        redirectTo:
          "https://app.example.com/update-password?redirect=%2Fdesktop-authorize%3Fauthorization_id%3Dabc123",
        captchaToken: undefined,
      },
    );
  });

  it("returns a confirmed registration to the desktop sign-in", async () => {
    await registerUser({
      email: "person@example.com",
      password: "a-password",
      desktopAuthorizePath: DESKTOP_AUTHORIZE_PATH,
    });

    expect(supabaseAuth.signUp).toHaveBeenCalledWith({
      email: "person@example.com",
      password: "a-password",
      options: {
        captchaToken: undefined,
        emailRedirectTo:
          "https://app.example.com/desktop-authorize?authorization_id=abc123",
      },
    });
  });

  it("returns the session of a registration that needs no confirmation", async () => {
    const session = { access_token: "access-1" };
    supabaseAuth.signUp.mockResolvedValue({
      data: { user: { id: "user-1" }, session },
      error: null,
    });

    const registration = await registerUser({
      email: "person@example.com",
      password: "a-password",
    });

    expect(registration.session).toEqual(session);
  });

  it("ends only this browser's session on a sign-out", async () => {
    await signOutUser({ isManuallySignedOut: false });

    expect(supabaseAuth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("approves a desktop request without leaving the page", async () => {
    supabaseAuth.oauth.getAuthorizationDetails.mockResolvedValue({
      data: { authorization_id: "abc123" },
      error: null,
    });
    supabaseAuth.oauth.approveAuthorization.mockResolvedValue({
      data: { redirect_url: RETURN_LINK },
      error: null,
    });

    expect(await approveDesktopAuthorization(DESKTOP_REQUEST)).toBe(
      RETURN_LINK,
    );
    expect(supabaseAuth.oauth.approveAuthorization).toHaveBeenCalledWith(
      "abc123",
      { skipBrowserRedirect: true },
    );
  });

  it("asks for no second approval when the person approved the app before", async () => {
    supabaseAuth.oauth.getAuthorizationDetails.mockResolvedValue({
      data: { redirect_url: RETURN_LINK },
      error: null,
    });

    expect(await approveDesktopAuthorization(DESKTOP_REQUEST)).toBe(
      RETURN_LINK,
    );
    expect(supabaseAuth.oauth.approveAuthorization).not.toHaveBeenCalled();
  });

  it.each([
    ["another account", { user: { id: "user-2" } }],
    ["no account", null],
  ])(
    "approves nothing when this browser has %s by now",
    async (_name, session) => {
      supabaseAuth.getSession.mockResolvedValue({
        data: { session },
        error: null,
      });
      supabaseAuth.oauth.getAuthorizationDetails.mockResolvedValue({
        data: { redirect_url: RETURN_LINK },
        error: null,
      });

      expect(await approveDesktopAuthorization(DESKTOP_REQUEST)).toBe(
        undefined,
      );
      expect(supabaseAuth.oauth.getAuthorizationDetails).not.toHaveBeenCalled();
      expect(supabaseAuth.oauth.approveAuthorization).not.toHaveBeenCalled();
    },
  );

  it("passes an undefined captcha token to Supabase when none is given", async () => {
    await registerUser({
      email: "person@example.com",
      password: "a-password",
    });

    expect(supabaseAuth.signUp).toHaveBeenCalledWith({
      email: "person@example.com",
      password: "a-password",
      options: { captchaToken: undefined },
    });
  });
});

describe("authClientHelpers in the desktop shell", () => {
  const platformSession: PlatformSession = {
    userId: "user-1",
    email: "person@example.com",
    accessToken: "access-1",
    accessTokenExpiresAt: Date.now() + 3_600_000,
    mode: "online",
  };
  const authProvider: AuthProvider = {
    getSession: vi.fn(),
    signIn: vi.fn(async () => {
      return platformSession;
    }),
    signOut: vi.fn(),
    refreshIfNeeded: vi.fn(),
    onAuthChange: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    platformState.isDesktop = true;
    PlatformRegistry.setImpls({
      authProvider,
      duckDb: {} as PlatformImpls["duckDb"],
      datasetBlobStore: {} as PlatformImpls["datasetBlobStore"],
    });
  });

  afterEach(() => {
    platformState.isDesktop = false;
    PlatformRegistry.resetForTests();
  });

  it("does not send the captcha token to the desktop sign-in", async () => {
    await signInWithPassword(
      {
        email: "person@example.com",
        password: "a-password",
        captchaToken: "token-1",
      },
      { isManuallySignedOut: false },
    );

    expect(authProvider.signIn).toHaveBeenCalledWith({
      kind: "password",
      email: "person@example.com",
      password: "a-password",
    });
    expect(supabaseAuth.signInWithPassword).not.toHaveBeenCalled();
  });
});
