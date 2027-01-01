/**
 * Exercises the password form and auth guards with the browser auth SDK.
 * The SDK uses simulated HTTP responses, so saving emits the real USER_UPDATED
 * event and useAuth invalidates the router during the follow-up sign-in.
 */
import { createClient } from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __setIpcBridgeForTests } from "$/platform/ipc/client";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { useAuth } from "@/hooks/auth/useAuth";
import { Route as ProfileRoute } from "@/routes/_auth/$workspaceSlug/profile";
import { Route as WorkspaceRoute } from "@/routes/_auth/$workspaceSlug/route";
import { Route as AuthRoute } from "@/routes/_auth/route";
import { Route as SignInRoute } from "@/routes/signin";
import { Route as UpdatePasswordRoute } from "@/routes/update-password";
import { act, cleanup, fireEvent, render, screen } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import type { AvaRouterRootContext } from "@/config/AvaRouter";

const authFetch = vi.hoisted(() => {
  return vi.fn<typeof fetch>();
});

const captcha = vi.hoisted((): { token: string | undefined } => {
  return { token: undefined };
});

vi.mock("@/lib/captcha/useCaptcha", () => {
  return {
    useCaptcha: () => {
      return {
        captchaWidget: undefined,
        runWithCaptchaToken: (
          run: (captchaToken: string | undefined) => Promise<unknown>,
        ) => {
          return run(captcha.token);
        },
      };
    },
  };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  const client = createClient("https://api.example.test", "test-key", {
    global: { fetch: authFetch },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return {
    AvaSupabase: {
      db: () => {
        return client;
      },
    },
  };
});

// Keep the real Profile page, workspace loader and session checks without
// starting unrelated app-shell and onboarding queries.
vi.mock("@/components/layouts/RootLayout/RootLayout", () => {
  return { RootLayout: Outlet };
});
vi.mock("@/components/layouts/AppSlate/AppToolbar/AppToolbar", () => {
  return {
    AppToolbar: () => {
      return null;
    },
  };
});
vi.mock("@/views/ProfileView/TutorialSection/TutorialSection", () => {
  return {
    TutorialSection: () => {
      return null;
    },
  };
});

const USER = {
  id: crypto.randomUUID(),
  email: "person@example.test",
  aud: "authenticated",
  app_metadata: {},
  user_metadata: {},
  created_at: "",
};

const WORKSPACE = {
  id: crypto.randomUUID(),
  owner_id: USER.id,
  name: "Example",
  slug: "example",
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

function _sessionResponse(): Response {
  return Response.json({
    access_token: crypto.randomUUID(),
    refresh_token: crypto.randomUUID(),
    expires_in: 3600,
    token_type: "bearer",
    user: USER,
  });
}

function _getPasswordSignInBodies(): unknown[] {
  return authFetch.mock.calls.flatMap(([input, init]) => {
    const url = new URL(String(input));
    return url.searchParams.get("grant_type") === "password"
      ? [JSON.parse(String(init?.body))]
      : [];
  });
}

// Wires the file routes into a memory router without the rest of the app.
function _wireFileRoutes(getParentRoute: () => unknown): void {
  Object.assign(SignInRoute.options, { path: "/signin", getParentRoute });
  Object.assign(UpdatePasswordRoute.options, {
    path: "/update-password",
    getParentRoute,
  });
  Object.assign(AuthRoute.options, { id: "_auth", getParentRoute });
  Object.assign(WorkspaceRoute.options, {
    path: "$workspaceSlug",
    getParentRoute: () => {
      return AuthRoute;
    },
  });
  Object.assign(ProfileRoute.options, {
    path: "profile",
    getParentRoute: () => {
      return WorkspaceRoute;
    },
  });
}

function _mountRoutes(initialPath = "/update-password") {
  const root = createRootRouteWithContext<AvaRouterRootContext>()({
    component: Outlet,
  });
  _wireFileRoutes(() => {
    return root;
  });
  const home = createRoute({
    getParentRoute: () => {
      return AuthRoute;
    },
    path: "/",
    component: () => {
      return <div>Home</div>;
    },
  });
  const queryClient = new QueryClient();
  const history = createMemoryHistory({ initialEntries: [initialPath] });
  const visited: string[] = [];
  history.subscribe(({ location }) => {
    visited.push(location.pathname);
  });
  const router = createRouter({
    history,
    routeTree: root.addChildren([
      SignInRoute,
      UpdatePasswordRoute,
      AuthRoute.addChildren([home, WorkspaceRoute.addChildren([ProfileRoute])]),
    ]),
    context: { user: undefined, queryClient },
  });
  function App() {
    const { user } = useAuth(router);
    return <RouterProvider router={router} context={{ user }} />;
  }
  render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>,
  );
  return visited;
}

async function _submitPasswordUpdate(password = "updated") {
  const submit = await screen.findByRole("button", {
    name: "Update password",
  });
  const started = Promise.withResolvers<void>();
  const response = Promise.withResolvers<Response>();
  authFetch
    .mockResolvedValueOnce(Response.json(USER))
    .mockImplementationOnce(() => {
      started.resolve();
      return response.promise;
    });
  fireEvent.change(screen.getByLabelText(/^Password/), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText(/^Confirm Password/), {
    target: { value: password },
  });

  await act(async () => {
    fireEvent.click(submit);
    await started.promise;
  });
  return { response, submit };
}

describe("password update navigation", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "");
    authFetch.mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/workspace_memberships")) {
        return Response.json([{ workspace: WORKSPACE }]);
      }
      if (url.pathname.endsWith("/user_profiles")) {
        return Response.json({
          id: crypto.randomUUID(),
          membership_id: crypto.randomUUID(),
          user_id: USER.id,
          workspace_id: WORKSPACE.id,
          full_name: "Example User",
          display_name: "Example",
          created_at: WORKSPACE.created_at,
          updated_at: WORKSPACE.updated_at,
          polar_product_id: null,
          subscription_id: null,
        });
      }
      if (url.pathname.endsWith("/logout")) {
        return new Response(null, { status: 204 });
      }
      if (url.pathname.endsWith("/user")) {
        return Response.json(USER);
      }
      if (url.searchParams.get("grant_type") === "password") {
        return _sessionResponse();
      }
      throw new Error("Unexpected auth request");
    });
  });

  afterEach(async () => {
    cleanup();
    await AuthClient.signOut();
    JobSession.__resetForTests();
    AuthClient.resetManualSignOut();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    authFetch.mockReset();
    captcha.token = undefined;
    __setIpcBridgeForTests(undefined);
  });

  it("returns to Profile without waiting for the follow-up sign-in", async () => {
    await AuthClient.signIn({ email: USER.email, password: "initial" });
    const originalPath = window.location.href;
    const profilePath = "/example/profile";
    // Profile uses the browser pathname for the return destination.
    window.history.replaceState(null, "", profilePath);
    try {
      const visited = _mountRoutes(profilePath);
      const changePassword = { name: "Change password" };
      fireEvent.click(await screen.findByRole("button", changePassword));
      const { response } = await _submitPasswordUpdate();
      try {
        expect(await screen.findByRole("button", changePassword)).toBeVisible();
        expect(visited).toEqual(["/update-password", profilePath]);
        expect(JobSession.isTransitioning()).toBe(true);
        expect(JobSession.getSnapshot().scope).toBeUndefined();
      } finally {
        await act(async () => {
          response.resolve(_sessionResponse());
        });
      }
      expect(visited).not.toContain("/signin");
    } finally {
      window.history.replaceState(null, "", originalPath);
    }
  });

  it.each([200, 400])(
    "stays signed in on Profile when the first follow-up returns %i and the second fails",
    async (status) => {
      vi.spyOn(Logger, "warn").mockImplementation(() => {});
      await AuthClient.signIn({ email: USER.email, password: "initial" });
      const originalPath = window.location.href;
      const profilePath = "/example/profile";
      window.history.replaceState(null, "", profilePath);
      try {
        const visited = _mountRoutes(profilePath);
        const changePassword = { name: "Change password" };
        fireEvent.click(await screen.findByRole("button", changePassword));
        const first = await _submitPasswordUpdate();
        fireEvent.click(await screen.findByRole("button", changePassword));
        const second = await _submitPasswordUpdate("updated-again");
        const failure = () => {
          return Response.json({ msg: "Sign-in failed" }, { status: 400 });
        };
        await act(async () => {
          first.response.resolve(
            status === 200 ? _sessionResponse() : failure(),
          );
        });
        try {
          expect.soft(visited).not.toContain("/signin");
          expect(JobSession.isTransitioning()).toBe(true);
          expect(JobSession.getSnapshot().scope).toBeUndefined();
          expect(
            await screen.findByRole("button", changePassword),
          ).toBeVisible();
        } finally {
          await act(async () => {
            second.response.resolve(failure());
          });
        }
        expect((await AuthClient.getCurrentSession())?.user.id).toBe(USER.id);
        expect(await screen.findByRole("button", changePassword)).toBeVisible();
        expect(visited).not.toContain("/signin");
      } finally {
        window.history.replaceState(null, "", originalPath);
      }
    },
  );

  it.each(["succeeds", "fails"])(
    "keeps the form until home without visiting sign-in when reauthentication %s",
    async (outcome) => {
      await AuthClient.signIn({ email: USER.email, password: "initial" });
      const visited = _mountRoutes();
      vi.spyOn(Logger, "warn").mockImplementation(() => {});
      const { response, submit } = await _submitPasswordUpdate();
      expect(JobSession.isTransitioning()).toBe(true);
      expect(JobSession.getSnapshot().scope).toBeUndefined();
      expect.soft(visited).not.toContain("/signin");
      expect.soft(submit).toBeInTheDocument();

      response.resolve(
        outcome === "succeeds"
          ? _sessionResponse()
          : Response.json({ msg: "Sign-in failed" }, { status: 400 }),
      );
      expect(await screen.findByText("Home")).toBeInTheDocument();
      expect(visited).not.toContain("/signin");
      expect((await AuthClient.getCurrentSession())?.user.id).toBe(USER.id);
    },
  );

  it("signs in once with the saved email, new password and captcha token", async () => {
    const send = vi.fn();
    __setIpcBridgeForTests({ send, once: vi.fn() });
    await AuthClient.signIn({ email: USER.email, password: "initial" });
    _mountRoutes();
    captcha.token = "fake-captcha-token";
    await screen.findByRole("button", { name: "Update password" });
    authFetch.mockClear();

    const { response } = await _submitPasswordUpdate();
    expect(JobSession.getSnapshot().scope).toBeUndefined();
    await act(async () => {
      response.resolve(_sessionResponse());
    });
    expect(await screen.findByText("Home")).toBeInTheDocument();

    expect(_getPasswordSignInBodies()).toEqual([
      {
        email: USER.email,
        password: "updated",
        gotrue_meta_security: { captcha_token: "fake-captcha-token" },
      },
    ]);
    expect(LocationReadScope.getAuthenticatedUserId()).toBe(USER.id);
    expect(send).not.toHaveBeenCalled();
  });

  it("redirects signed-out visitors and returns to sign-in on sign-out", async () => {
    _mountRoutes();
    const submit = await screen.findByRole("button", { name: "Sign in" });
    fireEvent.change(screen.getByLabelText(/^Email/), {
      target: { value: USER.email },
    });
    fireEvent.change(screen.getByLabelText(/^Password/), {
      target: { value: "initial" },
    });
    fireEvent.click(submit);
    expect(await screen.findByText("Home")).toBeInTheDocument();
    await act(async () => {
      await AuthClient.signOut();
    });
    expect(
      await screen.findByRole("button", { name: "Sign in" }),
    ).toBeVisible();
  });
});
