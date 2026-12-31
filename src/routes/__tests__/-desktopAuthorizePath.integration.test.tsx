// Covers the pages that a person can pass on the way from the desktop app to
// `/desktop-authorize`: each one keeps the request, and none of them passes on
// or opens an address on another site.
import { notifications } from "@mantine/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route as ForgotPasswordRoute } from "@/routes/forgot-password";
import { Route as RegisterRoute } from "@/routes/register";
import { Route as SignInRoute } from "@/routes/signin";
import { Route as UpdatePasswordRoute } from "@/routes/update-password";
import { cleanup, fireEvent, render, screen, waitFor } from "@/test-utils";

const AUTHORIZE_PATH = "/desktop-authorize?authorization_id=abc123";
const SESSION = { user: { id: "user-1", email: "person@example.com" } };

/** What the pages must not pass on. */
const REFUSED_REDIRECTS = [
  "//example.com/desktop-authorize?authorization_id=abc123",
  "/\\example.com",
  "https://example.com/",
  `${AUTHORIZE_PATH}&next=x`,
];

// Spread without the types that tie them to the app's own root route.
const signInRouteOptions: object = SignInRoute.options;
const registerRouteOptions: object = RegisterRoute.options;
const forgotPasswordRouteOptions: object = ForgotPasswordRoute.options;
const updatePasswordRouteOptions: object = UpdatePasswordRoute.options;

const supabaseAuth = vi.hoisted(() => {
  return {
    getSession: vi.fn(),
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateUser: vi.fn(),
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

function _setSession(session: typeof SESSION | null): void {
  supabaseAuth.getSession.mockResolvedValue({ data: { session }, error: null });
}

function _createRootRoute() {
  return createRootRoute();
}

/** The pages that the auth pages lead to. */
function _createStubRoutes(rootRoute: ReturnType<typeof _createRootRoute>) {
  const getParentRoute = () => {
    return rootRoute;
  };
  const authorizeRoute = createRoute({
    getParentRoute,
    path: "/desktop-authorize",
    component: function AuthorizeStub() {
      const search: Readonly<{ authorization_id?: string }> =
        authorizeRoute.useSearch();
      return <p>Request {search.authorization_id}</p>;
    },
  });
  const homeRoute = createRoute({
    getParentRoute,
    path: "/",
    component: () => {
      return <p>Home page</p>;
    },
  });
  return [authorizeRoute, homeRoute] as const;
}

/** The auth pages of the app, beside stand-ins for where they lead. */
function _createRouteTree() {
  const rootRoute = _createRootRoute();
  const getParentRoute = () => {
    return rootRoute;
  };
  const [authorizeRoute, homeRoute] = _createStubRoutes(rootRoute);

  return rootRoute.addChildren([
    authorizeRoute,
    homeRoute,
    createRoute({
      ...signInRouteOptions,
      getParentRoute,
      path: "/signin",
    }),
    createRoute({
      ...registerRouteOptions,
      getParentRoute,
      path: "/register",
    }),
    createRoute({
      ...forgotPasswordRouteOptions,
      getParentRoute,
      path: "/forgot-password",
    }),
    createRoute({
      ...updatePasswordRouteOptions,
      getParentRoute,
      path: "/update-password",
    }),
  ]);
}

/** Opens one of the pages, with `redirect` in its address if there is one. */
function _renderAuthPage(
  options: Readonly<{ pathname: string; redirect?: string }>,
): void {
  const { pathname, redirect } = options;
  const router = createRouter({
    routeTree: _createRouteTree(),
    context: { user: SESSION.user },
    history: createMemoryHistory({
      initialEntries: [
        redirect === undefined
          ? pathname
          : `${pathname}?redirect=${encodeURIComponent(redirect)}`,
      ],
    }),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

async function _fillField({
  label,
  value,
}: Readonly<{ label: string; value: string }>): Promise<void> {
  // Mantine marks a required field with an asterisk in its label.
  const field = await screen.findByLabelText(new RegExp(`^${label}( \\*)?$`));
  fireEvent.change(field, { target: { value } });
}

function _press(name: string): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

async function _signIn(): Promise<void> {
  supabaseAuth.signInWithPassword.mockImplementation(async () => {
    _setSession(SESSION);
    return { data: SESSION, error: null };
  });
  await _fillField({ label: "Email", value: "person@example.com" });
  await _fillField({ label: "Password", value: "a-password" });
  _press("Sign in");
}

async function _register(): Promise<void> {
  await _fillField({ label: "Email", value: "person@example.com" });
  await _fillField({ label: "Password", value: "a-password" });
  await _fillField({ label: "Confirm Password", value: "a-password" });
  _press("Register");
}

async function _saveNewPassword(): Promise<void> {
  supabaseAuth.updateUser.mockResolvedValue({ data: SESSION, error: null });
  supabaseAuth.signInWithPassword.mockResolvedValue({
    data: SESSION,
    error: null,
  });
  await _fillField({ label: "Password", value: "a-password" });
  await _fillField({ label: "Confirm Password", value: "a-password" });
  _press("Update password");
}

describe("the desktop sign-in on the auth pages", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("VITE_APP_URL", "https://app.example.com/");
    _setSession(null);
    supabaseAuth.signUp.mockResolvedValue({
      data: { user: SESSION.user, session: null },
      error: null,
    });
    supabaseAuth.resetPasswordForEmail.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    cleanup();
    // Notifications live outside the page and would reach the next test.
    notifications.clean();
    vi.unstubAllEnvs();
  });

  describe.each([
    ["/signin", "Create account", "/register"],
    ["/signin", "Forgot your password?", "/forgot-password"],
    ["/register", "Back to the login page", "/signin"],
    ["/forgot-password", "Back to the login page", "/signin"],
  ])("the link on %s to '%s'", (pathname, name, target) => {
    it("keeps the request", async () => {
      _renderAuthPage({ pathname, redirect: AUTHORIZE_PATH });

      expect(await screen.findByRole("link", { name })).toHaveAttribute(
        "href",
        `${target}?redirect=${encodeURIComponent(AUTHORIZE_PATH)}`,
      );
    });

    it.each(REFUSED_REDIRECTS)("drops %s", async (redirect) => {
      _renderAuthPage({ pathname, redirect });

      expect(await screen.findByRole("link", { name })).toHaveAttribute(
        "href",
        target,
      );
    });
  });

  it.each(["/signin", "/register", "/forgot-password"])(
    "continues from %s at once when the browser has a session",
    async (pathname) => {
      _setSession(SESSION);

      _renderAuthPage({ pathname, redirect: AUTHORIZE_PATH });

      expect(await screen.findByText("Request abc123")).toBeInTheDocument();
    },
  );

  it("continues after a sign-in", async () => {
    _renderAuthPage({ pathname: "/signin", redirect: AUTHORIZE_PATH });

    await _signIn();

    expect(await screen.findByText("Request abc123")).toBeInTheDocument();
  });

  it.each(["//example.com", "/\\example.com", "https://example.com/"])(
    "stays on this site after a sign-in with the redirect %s",
    async (redirect) => {
      _renderAuthPage({ pathname: "/signin", redirect });

      await _signIn();

      expect(await screen.findByText("Home page")).toBeInTheDocument();
    },
  );

  it("puts the request into the confirmation email of a new account", async () => {
    _renderAuthPage({ pathname: "/register", redirect: AUTHORIZE_PATH });

    await _register();

    await waitFor(() => {
      expect(supabaseAuth.signUp).toHaveBeenCalledWith(
        expect.objectContaining({
          options: expect.objectContaining({
            emailRedirectTo: `https://app.example.com${AUTHORIZE_PATH}`,
          }),
        }),
      );
    });
  });

  it.each(REFUSED_REDIRECTS)(
    "keeps %s out of the confirmation email",
    async (redirect) => {
      _renderAuthPage({ pathname: "/register", redirect });

      await _register();

      await waitFor(() => {
        expect(supabaseAuth.signUp).toHaveBeenCalledWith(
          expect.objectContaining({
            options: expect.objectContaining({ emailRedirectTo: undefined }),
          }),
        );
      });
    },
  );

  it("continues at once when a new account needs no confirmation", async () => {
    supabaseAuth.signUp.mockImplementation(async () => {
      _setSession(SESSION);
      return { data: { user: SESSION.user, session: SESSION }, error: null };
    });
    _renderAuthPage({ pathname: "/register", redirect: AUTHORIZE_PATH });

    await _register();

    expect(await screen.findByText("Request abc123")).toBeInTheDocument();
    expect(
      screen.queryByText("Please check your email"),
    ).not.toBeInTheDocument();
  });

  it.each([
    [
      AUTHORIZE_PATH,
      `https://app.example.com/update-password?redirect=${encodeURIComponent(AUTHORIZE_PATH)}`,
    ],
    ...REFUSED_REDIRECTS.map((redirect) => {
      return [redirect, "https://app.example.com/update-password"];
    }),
  ])(
    "answers a reset request with the redirect %s with a link to %s",
    async (redirect, redirectTo) => {
      _renderAuthPage({ pathname: "/forgot-password", redirect });

      await _fillField({ label: "Email", value: "person@example.com" });
      _press("Reset password");

      await waitFor(() => {
        expect(supabaseAuth.resetPasswordForEmail).toHaveBeenCalledWith(
          "person@example.com",
          expect.objectContaining({ redirectTo }),
        );
      });
    },
  );

  it("sends a person whose reset link has no session to sign in with the request", async () => {
    _renderAuthPage({ pathname: "/update-password", redirect: AUTHORIZE_PATH });

    expect(
      await screen.findByRole("link", { name: "Create account" }),
    ).toHaveAttribute(
      "href",
      `/register?redirect=${encodeURIComponent(AUTHORIZE_PATH)}`,
    );
  });

  it("continues after a new password", async () => {
    _setSession(SESSION);
    _renderAuthPage({ pathname: "/update-password", redirect: AUTHORIZE_PATH });

    await _saveNewPassword();

    expect(await screen.findByText("Request abc123")).toBeInTheDocument();
  });

  it.each(["//example.com", "/\\example.com", "https://example.com/"])(
    "stays on this site after a new password with the redirect %s",
    async (redirect) => {
      _setSession(SESSION);
      _renderAuthPage({ pathname: "/update-password", redirect });

      await _saveNewPassword();

      expect(await screen.findByText("Home page")).toBeInTheDocument();
    },
  );
});
