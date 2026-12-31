// What the tests of the page do and expect on the screen.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { expect, vi } from "vitest";
import { Route as DesktopAuthorizeRoute } from "@/routes/desktop-authorize";
import { act, fireEvent, render, screen } from "@/test-utils";

/** The address of the page with one open request. */
export const AUTHORIZE_PATH = "/desktop-authorize?authorization_id=abc123";

/** The heading of a request that nobody can continue. */
export const ENDED_TITLE = "This sign-in request has ended";

/** The button that approves the request, once the page shows it. */
export function findContinueButton(): Promise<HTMLElement> {
  return screen.findByRole("button", { name: "Continue" });
}

/** Approves the request as the person does. */
export async function selectContinue(): Promise<void> {
  fireEvent.click(await findContinueButton());
}

/** Lets the clock and the page's own timer go on. */
export function passTime(durationMs: number): void {
  act(() => {
    vi.advanceTimersByTime(durationMs);
  });
}

/** Fails unless the page says that the request has ended. */
export async function expectEnded(): Promise<void> {
  expect(
    await screen.findByRole("heading", { name: ENDED_TITLE }),
  ).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent(ENDED_TITLE);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Open Avandar" }),
  ).not.toBeInTheDocument();
}

// Spread without the types that tie them to the app's own root route.
const desktopAuthorizeRouteOptions: object = DesktopAuthorizeRoute.options;

/** Opens `path` as a page load in this tab does. */
export function renderAuthorizePage(path: string = AUTHORIZE_PATH): void {
  const rootRoute = createRootRoute();
  const authorizeRoute = createRoute({
    ...desktopAuthorizeRouteOptions,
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
