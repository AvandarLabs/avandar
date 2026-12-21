import { ModalsProvider } from "@mantine/modals";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { DEFAULT_MODAL_PROPS } from "@/config/Theme";
import { act, fireEvent, render, screen } from "@/test-utils";
import { useConfirmLeavingFailedMapSave } from "@/views/GisApp/useConfirmLeavingFailedMapSave/useConfirmLeavingFailedMapSave";
import type { MapSaveState } from "@/views/GisApp/useAvaMapEditor/useAvaMapEditor";
import type { ReactNode } from "react";

/** Renders a map route that reports `saveState`, plus a map list route. */
async function _renderMapRoute(saveState: MapSaveState) {
  function MapEditorPage(): ReactNode {
    useConfirmLeavingFailedMapSave(saveState);
    return <p>Map editor</p>;
  }
  const rootRoute = createRootRoute({ component: Outlet });
  const mapRoute = createRoute({
    getParentRoute: () => {
      return rootRoute;
    },
    path: "/map",
    component: MapEditorPage,
  });
  const mapListRoute = createRoute({
    getParentRoute: () => {
      return rootRoute;
    },
    path: "/maps",
    component: () => {
      return <p>Map list</p>;
    },
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([mapRoute, mapListRoute]),
    history: createMemoryHistory({ initialEntries: ["/map"] }),
  });
  // The workspace layout mounts ModalsProvider above every map route.
  render(<RouterProvider router={router} />, {
    wrapper: ({ children }) => {
      return (
        <ModalsProvider modalProps={DEFAULT_MODAL_PROPS}>
          {children}
        </ModalsProvider>
      );
    },
  });
  await screen.findByText("Map editor");
  return router;
}

/** Starts navigating to the map list, the way an in-app link does. */
function _goToMapList(router: Awaited<ReturnType<typeof _renderMapRoute>>) {
  act(() => {
    router.history.push("/maps");
  });
}

describe("useConfirmLeavingFailedMapSave", () => {
  it("leaves a map whose save failed once the author confirms", async () => {
    const router = await _renderMapRoute("failed");

    _goToMapList(router);
    fireEvent.click(
      await screen.findByRole("button", { name: "Leave without saving" }),
    );

    expect(await screen.findByText("Map list")).toBeVisible();
  });

  it("keeps the author on a map whose save failed when they stay", async () => {
    const router = await _renderMapRoute("failed");

    _goToMapList(router);
    fireEvent.click(
      await screen.findByRole("button", { name: "Stay on this map" }),
    );

    await screen.findByText("Map editor");
    expect(router.state.location.pathname).toBe("/map");
  });

  it.each<MapSaveState>(["saved", "unsaved", "saving"])(
    "leaves a %s map without asking",
    async (saveState) => {
      const router = await _renderMapRoute(saveState);

      _goToMapList(router);

      expect(await screen.findByText("Map list")).toBeVisible();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    },
  );
});
