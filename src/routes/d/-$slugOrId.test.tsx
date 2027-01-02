/** Route-adapter coverage for the public data page slug-or-ID viewer. */
import { Model } from "@avandar/models";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@/test-utils";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataPageRouteOutcome } from "@/clients/dataPages/DataPageRouteResolver/DataPageRouteResolver";
import type { ComponentType } from "react";

const { makeDataPageRouteOutcomeFromPublicRouteMock, routeDepsSentinel } =
  vi.hoisted(() => {
    // The resolver is mocked, so no dep is ever called here. A sentinel is what
    // makes the wiring observable: the route must hand the resolver the deps
    // that `DataPageRouteUtils` holds, not deps of its own.
    const sentinel = { sentinel: "public-data-page-route-deps" };
    return {
      makeDataPageRouteOutcomeFromPublicRouteMock:
        vi.fn<
          (
            params: Readonly<{ slugOrId: string; deps: unknown }>,
          ) => Promise<DataPageRouteOutcome>
        >(),
      routeDepsSentinel: sentinel,
    };
  });

vi.mock(
  "@/clients/dataPages/DataPageRouteResolver/DataPageRouteResolver",
  () => {
    return {
      DataPageRouteResolver: {
        makeDataPageRouteOutcomeFromPublicRoute:
          makeDataPageRouteOutcomeFromPublicRouteMock,
      },
    };
  },
);

vi.mock("@/clients/dataPages/DataPageRouteUtils/DataPageRouteUtils", () => {
  return { DataPageRouteUtils: routeDepsSentinel };
});

vi.mock(
  "@/views/DataPagesApp/DataPageViewerView/DataPageAccessDeniedView/DataPageAccessDeniedView",
  async () => {
    const { createElement } = await import("react");
    return {
      DataPageAccessDeniedView: ({
        canSwitchAccount,
      }: {
        canSwitchAccount?: boolean;
      }) => {
        return createElement(
          "div",
          { "data-testid": "data-page-access-denied" },
          canSwitchAccount ? "switch-account" : "no-account-switch",
        );
      },
    };
  },
);

vi.mock(
  "@/views/DataPagesApp/DataPageViewerView/DataPageViewerView",
  async () => {
    const { createElement } = await import("react");
    return {
      DataPageViewerView: ({
        dataPage,
        mode,
      }: {
        dataPage: DataPage.T;
        mode?: string;
      }) => {
        return createElement(
          "div",
          { "data-testid": "data-page-viewer" },
          `${dataPage.id}:${mode}`,
        );
      },
    };
  },
);

const { Route } = await import("./$slugOrId");

type LoaderArgs = {
  context: { queryClient: QueryClient; user: undefined };
  location: { href: string };
  params: { slugOrId: string };
};
type DataPageRouteLoader = (
  args: LoaderArgs,
) => Promise<Extract<DataPageRouteOutcome, { kind: "render" | "denied" }>>;

const DATA_PAGE_ID = "11111111-1111-4111-8111-111111111111" as DataPage.Id;
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222" as Workspace.Id;
const DATA_PAGE_SLUG = "route-data-page";

function _createDataPage(): DataPage.T {
  const now = new Date().toISOString();
  return Model.make("DataPage", {
    id: DATA_PAGE_ID,
    config: { root: { props: {} }, content: [] },
    createdAt: now,
    description: undefined,
    isPublic: true,
    isRestricted: false,
    pageType: "dashboard",
    name: "Route dashboard",
    ownerId: "33333333-3333-4333-8333-333333333333" as User.Id,
    ownerProfileId: "44444444-4444-4444-8444-444444444444" as UserProfile.Id,
    slug: DATA_PAGE_SLUG,
    updatedAt: now,
    visibility: "public",
    workspaceId: WORKSPACE_ID,
  });
}

function _createLoaderArgs(slugOrId: string): LoaderArgs {
  return {
    context: {
      queryClient: new QueryClient(),
      user: undefined,
    },
    location: { href: `https://app.avandar.test/d/${slugOrId}` },
    params: { slugOrId },
  };
}

function _getLoader(): DataPageRouteLoader {
  if (Route.options.loader === undefined) {
    throw new Error("The dashboard route must define a loader.");
  }

  // Route options also allow object loaders; this route defines a function.
  return Route.options.loader as DataPageRouteLoader;
}

function _getComponent(): ComponentType {
  if (Route.options.component === undefined) {
    throw new Error("The dashboard route must define a component.");
  }

  return Route.options.component;
}

function _setResolverOutcome(outcome: DataPageRouteOutcome): void {
  makeDataPageRouteOutcomeFromPublicRouteMock.mockResolvedValue(outcome);
}

function _setLoaderData(
  outcome: Extract<DataPageRouteOutcome, { kind: "render" | "denied" }>,
): void {
  vi.spyOn(Route, "useLoaderData").mockReturnValue(outcome);
}

afterEach(() => {
  makeDataPageRouteOutcomeFromPublicRouteMock.mockReset();
  vi.restoreAllMocks();
});

describe("/d/$slugOrId", () => {
  it("renders the resolver's dashboard and supplies published viewer mode", async () => {
    const dataPage = _createDataPage();
    _setResolverOutcome({ kind: "render", dataPage });

    const result = await _getLoader()(_createLoaderArgs(DATA_PAGE_SLUG));
    _setLoaderData(result);
    const DataPageVanityPage = _getComponent();
    render(<DataPageVanityPage />);

    expect(result).toEqual({ kind: "render", dataPage });
    expect(makeDataPageRouteOutcomeFromPublicRouteMock).toHaveBeenCalledWith({
      slugOrId: DATA_PAGE_SLUG,
      deps: routeDepsSentinel,
    });
    expect(
      makeDataPageRouteOutcomeFromPublicRouteMock.mock.calls[0]?.[0].deps,
    ).toBe(routeDepsSentinel);
    expect(screen.getByTestId("data-page-viewer")).toHaveTextContent(
      `${dataPage.id}:published`,
    );
  });

  it("renders a denied dashboard with an account-switch action", () => {
    _setLoaderData({ kind: "denied" });
    const DataPageVanityPage = _getComponent();
    render(<DataPageVanityPage />);

    expect(screen.getByTestId("data-page-access-denied")).toHaveTextContent(
      "switch-account",
    );
  });

  it("redirects a public dashboard ID to its canonical slug", async () => {
    _setResolverOutcome({
      kind: "redirectToPublic",
      slugOrId: "canonical-data-page",
    });

    await expect(
      _getLoader()(_createLoaderArgs(DATA_PAGE_ID)),
    ).rejects.toMatchObject({
      options: {
        params: { slugOrId: "canonical-data-page" },
        replace: true,
        to: "/d/$slugOrId",
      },
    });
  });

  it("redirects a workspace dashboard to its workspace route", async () => {
    _setResolverOutcome({
      kind: "redirectToWorkspace",
      slugOrId: "workspace-data-page",
      workspaceSlug: "acme",
    });

    await expect(
      _getLoader()(_createLoaderArgs("workspace-data-page")),
    ).rejects.toMatchObject({
      options: {
        params: {
          slugOrId: "workspace-data-page",
          workspaceSlug: "acme",
        },
        replace: true,
        to: "/$workspaceSlug/d/$slugOrId",
      },
    });
  });

  it("redirects anonymous viewers to sign in with the current location", async () => {
    _setResolverOutcome({ kind: "signIn" });
    const locationHref = "https://app.avandar.test/d/private-data-page";

    await expect(
      _getLoader()(_createLoaderArgs("private-data-page")),
    ).rejects.toMatchObject({
      options: {
        search: { redirect: locationHref },
        to: "/signin",
      },
    });
  });
});
