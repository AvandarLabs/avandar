/**
 * Unit tests for `authClientHelpers`, covering web and desktop auth routing,
 * loading desktop hosts, unavailable vs empty session reads, and superseded
 * sign-in transition fencing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import {
  getCurrentSession,
  readSessionForAuth,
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
    signOut: vi.fn(),
    resetPasswordForEmail: vi.fn(),
  };
});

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

function _createDeferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function _installDesktopProvider(authProvider: AuthProvider): void {
  PlatformRegistry.setImpls({
    authProvider,
    duckDb: {} as PlatformImpls["duckDb"],
    datasetBlobStore: {} as PlatformImpls["datasetBlobStore"],
  });
}

describe("authClientHelpers on the web", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    platformState.isDesktop = false;
    supabaseAuth.getSession.mockResolvedValue({
      data: { session: null },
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
    supabaseAuth.signOut.mockResolvedValue({ error: null });
    supabaseAuth.resetPasswordForEmail.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    PlatformRegistry.resetForTests();
    JobSession.__resetForTests();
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
        redirectTo: `${import.meta.env.VITE_APP_URL}/update-password`,
        captchaToken: "token-1",
      },
    );
  });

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

  it("distinguishes an empty web session from a rejected lookup without logging", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(readSessionForAuth()).resolves.toEqual({
      kind: "known",
      session: undefined,
    });

    supabaseAuth.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: new Error("storage offline"),
    });
    await expect(readSessionForAuth()).resolves.toEqual({
      kind: "unavailable",
    });

    supabaseAuth.getSession.mockRejectedValueOnce(new Error("sdk boom"));
    await expect(readSessionForAuth()).resolves.toEqual({
      kind: "unavailable",
    });
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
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
  let authProvider: AuthProvider;

  beforeEach(() => {
    vi.clearAllMocks();
    platformState.isDesktop = true;
    authProvider = {
      getSession: vi.fn(async () => {
        return platformSession;
      }),
      signIn: vi.fn(async () => {
        return platformSession;
      }),
      signOut: vi.fn(async () => {}),
      refreshIfNeeded: vi.fn(async () => {}),
      onAuthChange: vi.fn(() => {
        return () => {};
      }),
    };
    _installDesktopProvider(authProvider);
  });

  afterEach(() => {
    platformState.isDesktop = false;
    vi.unstubAllGlobals();
    PlatformRegistry.resetForTests();
    JobSession.__resetForTests();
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

  it("routes desktop reads, sign-in, and sign-out via Electrobun ID before marker arrives", async () => {
    platformState.isDesktop = false;
    vi.stubGlobal("window", { __electrobunWebviewId: 1 });

    const readResult = await readSessionForAuth();
    const current = await getCurrentSession();
    await signInWithPassword(
      { email: "person@example.com", password: "secret" },
      { isManuallySignedOut: false },
    );
    await signOutUser({ isManuallySignedOut: false });

    expect(readResult.kind).toBe("known");
    expect(current?.user.id).toBe("user-1");
    expect(supabaseAuth.getSession).not.toHaveBeenCalled();
    expect(supabaseAuth.signInWithPassword).not.toHaveBeenCalled();
    expect(supabaseAuth.signOut).not.toHaveBeenCalled();
  });

  it("returns unavailable without logging when desktop session lookup fails or provider is missing", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(authProvider.getSession).mockRejectedValueOnce(
      new Error("ipc timeout"),
    );

    await expect(readSessionForAuth()).resolves.toEqual({
      kind: "unavailable",
    });

    PlatformRegistry.resetForTests();
    await expect(readSessionForAuth()).resolves.toEqual({
      kind: "unavailable",
    });
    expect(supabaseAuth.getSession).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("fences a superseded sign-in so its late resolution or rejection is ignored", async () => {
    const first = _createDeferred<PlatformSession>();
    const second = _createDeferred<PlatformSession>();
    vi.mocked(authProvider.signIn)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const state = { isManuallySignedOut: false };

    const firstAttempt = signInWithPassword(
      { email: "a@example.com", password: "pw" },
      state,
    );
    const secondAttempt = signInWithPassword(
      { email: "b@example.com", password: "pw" },
      state,
    );

    second.resolve({ ...platformSession, userId: "user-b" });
    await expect(secondAttempt).resolves.toMatchObject({
      user: { id: "user-b" },
    });

    first.resolve({ ...platformSession, userId: "user-a" });
    await expect(firstAttempt).rejects.toThrow(/superseded/i);
    expect(authProvider.getSession).not.toHaveBeenCalled();

    const third = _createDeferred<PlatformSession>();
    const fourth = _createDeferred<PlatformSession>();
    vi.mocked(authProvider.signIn)
      .mockReturnValueOnce(third.promise)
      .mockReturnValueOnce(fourth.promise);
    const staleReject = signInWithPassword(
      { email: "a@example.com", password: "pw" },
      state,
    );
    const activeAttempt = signInWithPassword(
      { email: "b@example.com", password: "pw" },
      state,
    );
    third.reject(new Error("stale failure"));
    await expect(staleReject).rejects.toThrow(/stale failure/);
    fourth.resolve({ ...platformSession, userId: "user-b" });
    await expect(activeAttempt).resolves.toMatchObject({
      user: { id: "user-b" },
    });
    expect(authProvider.getSession).not.toHaveBeenCalled();
  });
});
