import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { registerSavedPageSignOutGuard } from "@/lib/auth/savedPageSignOutGuard";
import { TestProviders } from "@/test-utils";
import { Navbar } from "./Navbar";

const mocks = vi.hoisted(() => {
  return { signOut: vi.fn() };
});
vi.mock("@/clients/AuthClient/AuthClient", () => {
  return { AuthClient: { signOut: mocks.signOut } };
});
vi.mock("@/clients/WorkspaceClient", () => {
  return {
    WorkspaceClient: {
      useGetWorkspacesOfCurrentUser: () => {
        return [[], false];
      },
    },
  };
});
vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return undefined;
    },
  };
});
vi.mock("./NavbarHeader", () => {
  return {
    NavbarHeader: ({ onSignOut }: { onSignOut: () => void }) => {
      return <button onClick={onSignOut}>Sign Out</button>;
    },
  };
});
vi.mock("./NavbarLinkSections", () => {
  return {
    NavbarLinkSections: () => {
      return null;
    },
  };
});
vi.mock("@/components/forms/CreateWorkspaceForm/CreateWorkspaceForm", () => {
  return {
    CreateWorkspaceForm: () => {
      return null;
    },
  };
});

beforeEach(() => {
  mocks.signOut.mockReset().mockResolvedValue(undefined);
});

it("ends the session only after the open saved page agrees", async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routeTree: createRootRoute({
      component: () => {
        return (
          <Navbar
            isMobileNavbarOpened={false}
            onToggleMobileNavbar={() => {}}
            navbarLinks={[]}
            utilityLinks={[]}
          />
        );
      },
    }),
  });
  const invalidate = vi.spyOn(router, "invalidate");
  const shouldBlock = vi.fn(async () => {
    return true;
  });
  const unregister = registerSavedPageSignOutGuard(router, shouldBlock);
  render(
    <TestProviders>
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </TestProviders>,
  );
  const button = await screen.findByRole("button", { name: "Sign Out" });
  fireEvent.click(button);
  await waitFor(() => {
    return expect(shouldBlock).toHaveBeenCalledTimes(1);
  });
  await Promise.resolve();
  expect(mocks.signOut).not.toHaveBeenCalled();
  expect(invalidate).not.toHaveBeenCalled();

  unregister();
  fireEvent.click(button);
  await waitFor(() => {
    return expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });
  await waitFor(() => {
    return expect(invalidate).toHaveBeenCalled();
  });
});
