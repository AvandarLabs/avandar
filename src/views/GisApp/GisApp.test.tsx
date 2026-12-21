/**
 * GisApp must sit inside AppSlate so the map uses the shared slate Paper,
 * and it is the only place in the GIS view that asks for DuckDB Spatial.
 */

import { Model } from "@avandar/models";
import { ModalsProvider } from "@mantine/modals";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { DEFAULT_MODAL_PROPS } from "@/config/Theme";
import { act, fireEvent, render, screen } from "@/test-utils";
import { GisApp } from "@/views/GisApp/GisApp";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { MapSaveStatus } from "@/views/GisApp/useAvaMapEditor/useAvaMapEditor";
import type { ReactNode } from "react";

const { ensureSpatialMock, useGisAppMock } = vi.hoisted(() => {
  return { ensureSpatialMock: vi.fn(), useGisAppMock: vi.fn() };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      ensureSpatial: ensureSpatialMock,
      getSpatialAvailability: () => {
        return "loading";
      },
      subscribeSpatialAvailability: () => {
        return () => {
          return undefined;
        };
      },
    },
  };
});

vi.mock("@/views/GisApp/useGisApp/useGisApp", () => {
  return {
    useGisApp: useGisAppMock,
  };
});

vi.mock("@/views/GisApp/GisAppMapShell", () => {
  return {
    GisAppMapShell: () => {
      return <div data-testid="gis-map-shell">Map shell</div>;
    },
  };
});

vi.mock("@/components/layouts/AppSlate/AppSlate", () => {
  return {
    AppSlate: ({ children }: { children: ReactNode }) => {
      return <main data-testid="app-layout">{children}</main>;
    },
  };
});

function _createAvaMap(): AvaMap.T {
  return Model.make("AvaMap", {
    id: uuid<AvaMap.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
    createdAt: "2026-08-14T00:00:00.000Z",
    updatedAt: "2026-08-14T00:00:00.000Z",
    name: "Untitled map",
    description: undefined,
    isPublic: false,
    isRestricted: false,
    slug: undefined,
    config: AvaMapConfig.makeEmpty(),
  });
}

async function _renderMapRoute(saveStatus: MapSaveStatus) {
  useGisAppMock.mockReturnValue({ saveStatus, isChromeHidden: true });
  const rootRoute = createRootRoute({ component: Outlet });
  const map = _createAvaMap();
  const mapRoute = createRoute({
    getParentRoute: () => {
      return rootRoute;
    },
    path: "/map",
    component: () => {
      return <GisApp avaMap={map} jitterSalt="map-salt" />;
    },
  });
  const listRoute = createRoute({
    getParentRoute: () => {
      return rootRoute;
    },
    path: "/maps",
    component: () => {
      return <p>Map list</p>;
    },
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([mapRoute, listRoute]),
    history: createMemoryHistory({ initialEntries: ["/map"] }),
  });
  render(<RouterProvider router={router} />, {
    wrapper: ({ children }) => {
      return (
        <ModalsProvider modalProps={DEFAULT_MODAL_PROPS}>
          {children}
        </ModalsProvider>
      );
    },
  });
  await screen.findByTestId("gis-map-shell");
  return router;
}

describe("GisApp", () => {
  beforeEach(() => {
    ensureSpatialMock.mockReset();
    ensureSpatialMock.mockResolvedValue(true);
  });

  it("renders the map shell inside the shared app canvas layout", async () => {
    await _renderMapRoute({ saveState: "saved", failureReason: undefined });

    expect(screen.getByTestId("app-layout")).toContainElement(
      screen.getByTestId("gis-map-shell"),
    );
  });

  // Nothing downstream asks for Spatial: `useMapLayersData`, the geometry
  // picker and the Area and Buffer map tools all read the capability without
  // asking, so if this stops happening they wait on "loading" for the life of
  // the page.
  it("requests the Spatial extension on mount, before any layer exists", async () => {
    await _renderMapRoute({ saveState: "saved", failureReason: undefined });

    expect(ensureSpatialMock).toHaveBeenCalledTimes(1);
  });

  it("guards a failed save even while the map controls are hidden", async () => {
    const router = await _renderMapRoute({
      saveState: "failed",
      failureReason: "conflict",
    });
    act(() => {
      router.history.push("/maps");
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Stay on this map" }),
    );
    expect(router.state.location.pathname).toBe("/map");
  });
});
