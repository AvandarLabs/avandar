import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import {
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
    signUp: vi.fn(),
    signInWithPassword: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    signOut: vi.fn(),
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

describe("authClientHelpers on the web", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    platformState.isDesktop = false;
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
    return vi.unstubAllGlobals();
  });

  it("removes every Supabase cache after a successful sign-out", async () => {
    const deleteCache = vi.fn(async () => {
      return true;
    });
    vi.stubGlobal("caches", {
      keys: async () => {
        return [
          "supabase-rest",
          "supabase-rest-v2",
          "supabase-drafts",
          "app-wasm",
          "duckdb-extensions",
        ];
      },
      delete: deleteCache,
    });
    await signOutUser({ isManuallySignedOut: false });
    expect(deleteCache.mock.calls).toEqual([
      ["supabase-rest"],
      ["supabase-rest-v2"],
      ["supabase-drafts"],
    ]);
  });

  it("does not clear caches when sign-out fails", async () => {
    const keys = vi.fn(async () => {
      return ["supabase-drafts"];
    });
    vi.stubGlobal("caches", { keys });
    const error = new Error("Sign-out failed");
    supabaseAuth.signOut.mockResolvedValue({ error });
    const state = { isManuallySignedOut: false };
    await expect(signOutUser(state)).rejects.toBe(error);
    expect(state.isManuallySignedOut).toBe(false);
    expect(keys).not.toHaveBeenCalled();
  });

  it("signs out when CacheStorage is unavailable", async () => {
    vi.stubGlobal("caches", undefined);
    await expect(
      signOutUser({ isManuallySignedOut: false }),
    ).resolves.toBeUndefined();
  });

  it("keeps successful sign-out successful if clearing a cache fails", async () => {
    const deleteCache = vi.fn(async (name: string) => {
      if (name === "supabase-rest") {
        throw new Error("Cache blocked");
      }
      return true;
    });
    vi.stubGlobal("caches", {
      keys: async () => {
        return ["supabase-rest", "supabase-drafts"];
      },
      delete: deleteCache,
    });
    const state = { isManuallySignedOut: false };
    await expect(signOutUser(state)).resolves.toBeUndefined();
    expect(state.isManuallySignedOut).toBe(true);
    expect(deleteCache).toHaveBeenCalledWith("supabase-drafts");
  });

  it("keeps successful sign-out successful if listing caches fails", async () => {
    vi.stubGlobal("caches", {
      keys: async () => {
        throw new Error("CacheStorage blocked");
      },
    });
    await expect(
      signOutUser({ isManuallySignedOut: false }),
    ).resolves.toBeUndefined();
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
