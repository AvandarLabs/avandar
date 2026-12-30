import { act, render } from "@testing-library/react";
import { StrictMode, useEffect, type ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { CURRENT_SCHEMA_VERSION } from "@/views/DashboardApp/AvaPage/migrations/config";
import { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridge";
import {
  useDashboardEditBridge,
  type DashboardEditBridge as BridgeHandle,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import {
  DashboardEditorStateManager,
  type DashboardEditorAppState,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

const DASHBOARD_A_ID = "11111111-1111-4111-8111-111111111111";
const DASHBOARD_B_ID = "22222222-2222-4222-8222-222222222222";

function _makePage(title: string): AvaPageData {
  return {
    root: {
      props: {
        title,
        subtitle: "",
        author: "",
        publishedAt: "",
        horizontalPadding: "md",
        verticalPadding: "md",
        containerMaxWidth: { unit: "%", value: 100 },
        theme: "default",
        typography: "system",
        isAuthorHidden: true,
        isPublishedAtHidden: true,
        isSubtitleHidden: true,
        isTitleHidden: false,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      },
    },
    content: [
      {
        type: "HeadingBlock",
        props: { id: "h-orig", text: title, level: 2, align: "left" },
      },
    ],
  };
}

type ProbeRef = {
  bridge?: BridgeHandle;
  state?: DashboardEditorAppState;
  dispatch?: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
};

/** Real child registering in the SAME commit as DashboardEditBridge. */
function RegisteringEditorChild({
  dashboardId,
  title,
  probe,
}: {
  dashboardId: string | undefined;
  title: string;
  probe: ProbeRef;
}): ReactElement | null {
  const dispatch = DashboardEditorStateManager.useDispatch();
  probe.bridge = useDashboardEditBridge();
  probe.state = DashboardEditorStateManager.useState();
  probe.dispatch = dispatch;

  useEffect(
    function registerActiveDashboard() {
      if (!dashboardId) {
        return;
      }
      dispatch.setActiveDashboard({
        dashboardId,
        editorData: _makePage(title),
      });
      return () => {
        dispatch.setActiveDashboard(undefined);
      };
    },
    [dashboardId, title, dispatch],
  );

  return null;
}

type RenderTreeOptions = {
  pathname: string;
  dashboardId: string | undefined;
  title: string;
  strictMode: boolean;
  probe: ProbeRef;
};

function _renderTree(options: RenderTreeOptions) {
  const inner = (
    <DashboardEditorStateManager.Provider>
      <DashboardEditBridge pathname={options.pathname}>
        <RegisteringEditorChild
          dashboardId={options.dashboardId}
          title={options.title}
          probe={options.probe}
        />
      </DashboardEditBridge>
    </DashboardEditorStateManager.Provider>
  );
  return options.strictMode ? <StrictMode>{inner}</StrictMode> : inner;
}

describe.each([false, true])(
  "dashboardEditDelivery same-commit lifecycle (StrictMode=%s)",
  (strictMode) => {
    it("opens a clean dashboard B after leaving an edited dashboard A through the list", async () => {
      const probe: ProbeRef = {};
      const view = render(
        _renderTree({
          pathname: `/acme/dashboards/edit/${DASHBOARD_A_ID}`,
          dashboardId: DASHBOARD_A_ID,
          title: "Alpha",
          strictMode,
          probe,
        }),
      );

      expect(probe.state?.activeDashboardId).toBe(DASHBOARD_A_ID);
      expect(probe.state?.editorData?.root.props?.title).toBe("Alpha");
      expect(probe.state?.hasUnsavedChanges).toBe(false);

      // Guarded manual edit marks dirty.
      act(() => {
        probe.dispatch!.updateEditorData({
          dashboardId: DASHBOARD_A_ID,
          revision: probe.state!.editorRevision,
          editorData: _makePage("Alpha Manual"),
        });
      });
      expect(probe.state?.hasUnsavedChanges).toBe(true);

      // Settled rename and insert on A.
      const routeA = probe.bridge!.getRoute();
      let renamePromise!: Promise<string>;
      let insertPromise!: Promise<string>;
      act(() => {
        renamePromise = probe.bridge!.submit({
          dashboardId: DASHBOARD_A_ID,
          epoch: routeA.epoch,
          pendingId: "rename-a",
          edit: { kind: "rename", title: "Alpha Renamed" },
          isCurrent: () => {
            return true;
          },
        });
        insertPromise = probe.bridge!.submit({
          dashboardId: DASHBOARD_A_ID,
          epoch: routeA.epoch,
          pendingId: "insert-a",
          edit: {
            kind: "insert",
            item: {
              type: "HeadingBlock",
              props: { id: "h-new", text: "Top", level: 2, align: "left" },
            },
            placement: { edge: "top", fallback: false },
          },
          isCurrent: () => {
            return true;
          },
        });
      });
      expect(await renamePromise).toBe("applied");
      expect(await insertPromise).toBe("applied");
      expect(probe.state?.editorData?.root.props?.title).toBe("Alpha Renamed");
      expect(probe.state?.editorData?.content[0]?.props.id).toBe("h-new");

      // Navigate A -> list -> B in place: A's draft is NOT resurrected on B.
      view.rerender(
        _renderTree({
          pathname: "/acme/dashboards",
          dashboardId: undefined,
          title: "List",
          strictMode,
          probe,
        }),
      );
      expect(probe.state?.activeDashboardId).toBeUndefined();

      view.rerender(
        _renderTree({
          pathname: `/acme/dashboards/edit/${DASHBOARD_B_ID}`,
          dashboardId: DASHBOARD_B_ID,
          title: "Beta",
          strictMode,
          probe,
        }),
      );
      expect(probe.state?.activeDashboardId).toBe(DASHBOARD_B_ID);
      expect(probe.state?.editorData?.root.props?.title).toBe("Beta");
      expect(probe.state?.hasUnsavedChanges).toBe(false);
    });
  },
);

describe("dashboardEditDelivery deterministic settlement and detached handles", () => {
  it("settles a submission as applied when its pendingId is already queued", async () => {
    const probe: ProbeRef = {};
    render(
      _renderTree({
        pathname: `/acme/dashboards/edit/${DASHBOARD_A_ID}`,
        dashboardId: DASHBOARD_A_ID,
        title: "Alpha",
        strictMode: false,
        probe,
      }),
    );

    const bridge = probe.bridge!;
    const route = bridge.getRoute();

    // Queue legacy epochless block then submit same pendingId via bridge:
    // must settle deterministically instead of hanging on no-op reducer.
    act(() => {
      probe.dispatch!.queuePendingBlock({
        pendingId: "dup-1",
        dashboardId: DASHBOARD_A_ID,
        block: {
          type: "HeadingBlock",
          props: { id: "h-dup", text: "Dup", level: 2, align: "left" },
        },
      });
    });
    let duplicatePromise!: Promise<string>;
    act(() => {
      duplicatePromise = bridge.submit({
        dashboardId: DASHBOARD_A_ID,
        epoch: route.epoch,
        pendingId: "dup-1",
        edit: {
          kind: "insert",
          item: {
            type: "HeadingBlock",
            props: { id: "h-dup", text: "Dup", level: 2, align: "left" },
          },
          placement: { edge: "bottom", fallback: false },
        },
        isCurrent: () => {
          return true;
        },
      });
    });
    expect(await duplicatePromise).toBe("applied");
  });

  it("settles a submission as stale when the bridge has unmounted", async () => {
    const probe: ProbeRef = {};
    const view = render(
      _renderTree({
        pathname: `/acme/dashboards/edit/${DASHBOARD_A_ID}`,
        dashboardId: DASHBOARD_A_ID,
        title: "Alpha",
        strictMode: false,
        probe,
      }),
    );

    const bridge = probe.bridge!;
    const route = bridge.getRoute();

    // Detached bridge handle after unmount rejects new submissions as stale.
    view.unmount();
    expect(bridge.getRoute().dashboardId).toBeUndefined();
    const afterUnmount = await bridge.submit({
      dashboardId: DASHBOARD_A_ID,
      epoch: route.epoch,
      pendingId: "after-unmount",
      edit: { kind: "rename", title: "Too Late" },
      isCurrent: () => {
        return true;
      },
    });
    expect(afterUnmount).toBe("stale");
  });

  it("cancels and settles buffered work as stale when isCurrent becomes false without an AbortSignal", async () => {
    const probe: ProbeRef = {};
    // Mount bridge on DASHBOARD_A_ID without registering editor yet (buffered).
    const view = render(
      _renderTree({
        pathname: `/acme/dashboards/edit/${DASHBOARD_A_ID}`,
        dashboardId: undefined,
        title: "Alpha",
        strictMode: false,
        probe,
      }),
    );
    const route = probe.bridge!.getRoute();
    let current = true;
    let bufferedPromise!: Promise<string>;
    act(() => {
      bufferedPromise = probe.bridge!.submit({
        dashboardId: DASHBOARD_A_ID,
        epoch: route.epoch,
        pendingId: "buf-stale",
        edit: { kind: "rename", title: "Should Cancel" },
        isCurrent: () => {
          return current;
        },
      });
    });

    // Predicate flips false with NO signal, then editor mounts.
    current = false;
    view.rerender(
      _renderTree({
        pathname: `/acme/dashboards/edit/${DASHBOARD_A_ID}`,
        dashboardId: DASHBOARD_A_ID,
        title: "Alpha",
        strictMode: false,
        probe,
      }),
    );
    const outcome = await bufferedPromise;
    expect(outcome).toBe("stale");
  });
});
