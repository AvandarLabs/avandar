import { act, render, waitFor } from "@testing-library/react";
import { memo, StrictMode, useEffect, useState } from "react";
import { describe, expect, it } from "vitest";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridge";
import {
  useDashboardEditBridge,
  type DashboardEditBridge as BridgeApi,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import {
  DashboardEditorStateManager,
  type DashboardEditorAppState,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

const DASH_A = "11111111-1111-4111-8111-111111111111";
const DASH_B = "22222222-2222-4222-8222-222222222222";

function _makeDoc(title: string) {
  return upgradeAvaPageData({ root: { props: { title } }, content: [] });
}

type Captured = {
  bridge?: BridgeApi;
  state?: DashboardEditorAppState;
  dispatch?: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
  mountChild?: () => void;
};

function Probe({ captured }: { captured: Captured }) {
  captured.bridge = useDashboardEditBridge();
  captured.state = DashboardEditorStateManager.useState();
  captured.dispatch = DashboardEditorStateManager.useDispatch();
  return null;
}

function RegisteringChild({
  dashboardId,
  title,
}: {
  dashboardId: string;
  title: string;
}) {
  const dispatch = DashboardEditorStateManager.useDispatch();
  useEffect(() => {
    dispatch.setActiveDashboard({ dashboardId, editorData: _makeDoc(title) });
    return () => {
      dispatch.setActiveDashboard(undefined);
    };
  }, [dashboardId, title, dispatch]);
  return null;
}

const DeferredChildOutlet = memo(function DeferredChildOutlet({
  dashboardId,
  title,
  captured,
}: {
  dashboardId: string;
  title: string;
  captured: Captured;
}) {
  const [mounted, setMounted] = useState(false);
  captured.mountChild = () => {
    setMounted(true);
  };
  return mounted ? (
    <RegisteringChild dashboardId={dashboardId} title={title} />
  ) : null;
});

describe("DashboardEditBridge staging, receipts, and direct navigation", () => {
  it("leaves active editor data and dirtiness untouched on same-batch submit then abort", async () => {
    const captured: Captured = {};
    render(
      <DashboardEditorStateManager.Provider>
        <DashboardEditBridge pathname={`/ws/dashboards/edit/${DASH_A}`}>
          <Probe captured={captured} />
          <RegisteringChild dashboardId={DASH_A} title="Alpha" />
        </DashboardEditBridge>
      </DashboardEditorStateManager.Provider>,
    );
    await waitFor(() => {
      expect(captured.state?.activeDashboardId).toBe(DASH_A);
    });

    const controller = new AbortController();
    let outcome: string | undefined;
    await act(async () => {
      const p = captured.bridge!.submit({
        dashboardId: DASH_A,
        epoch: captured.bridge!.getRoute().epoch,
        pendingId: "same-batch-abort",
        edit: { kind: "rename", title: "Should Not Apply" },
        isCurrent: () => {
          return true;
        },
        signal: controller.signal,
      });
      controller.abort();
      outcome = await p;
    });

    expect(outcome).toBe("stale");
    expect(captured.state?.editorData?.root.props?.title).toBe("Alpha");
    expect(captured.state?.hasUnsavedChanges).toBe(false);
  });

  it("rejects buffered edit when isCurrent flips false before child-only mount without parent rerender or AbortSignal", async () => {
    const captured: Captured = {};
    render(
      <DashboardEditorStateManager.Provider>
        <DashboardEditBridge pathname={`/ws/dashboards/edit/${DASH_A}`}>
          <Probe captured={captured} />
          <DeferredChildOutlet
            dashboardId={DASH_A}
            title="Alpha"
            captured={captured}
          />
        </DashboardEditBridge>
      </DashboardEditorStateManager.Provider>,
    );

    let current = true;
    const pending = captured.bridge!.submit({
      dashboardId: DASH_A,
      epoch: captured.bridge!.getRoute().epoch,
      pendingId: "flipped-predicate",
      edit: { kind: "rename", title: "Stale Title" },
      isCurrent: () => {
        return current;
      },
    });

    // Flip predicate without AbortSignal and mount ONLY the memoized child.
    current = false;
    await act(async () => {
      captured.mountChild!();
      await Promise.resolve();
    });

    await expect(pending).resolves.toBe("stale");
    expect(captured.state?.editorData?.root.props?.title).toBe("Alpha");
    expect(captured.state?.hasUnsavedChanges).toBe(false);
  });

  it("settles mixed epochless queuePendingBlock + epoched bridge.submit duplicate and preserves receipt across Puck echo and manual edit", async () => {
    const captured: Captured = {};
    render(
      <DashboardEditorStateManager.Provider>
        <DashboardEditBridge pathname={`/ws/dashboards/edit/${DASH_A}`}>
          <Probe captured={captured} />
          <DeferredChildOutlet
            dashboardId={DASH_A}
            title="Alpha"
            captured={captured}
          />
        </DashboardEditBridge>
      </DashboardEditorStateManager.Provider>,
    );

    const item = {
      type: "HeadingBlock" as const,
      props: {
        id: "h-1",
        text: "Intro",
        level: 2 as const,
        align: "left" as const,
      },
    };
    const epoch = captured.bridge!.getRoute().epoch;
    act(() => {
      captured.dispatch!.queuePendingBlock({
        pendingId: "dup-buffered",
        dashboardId: DASH_A,
        block: item,
      });
    });
    const pending = captured.bridge!.submit({
      dashboardId: DASH_A,
      epoch,
      pendingId: "dup-buffered",
      edit: {
        kind: "insert",
        item,
        placement: { edge: "bottom", fallback: false },
      },
      isCurrent: () => {
        return true;
      },
    });

    await act(async () => {
      captured.mountChild!();
      await Promise.resolve();
    });
    await expect(pending).resolves.toBe("applied");
    expect(captured.state?.editorData?.content).toHaveLength(1);
    expect(
      captured.bridge!.getReceipt?.({ epoch, pendingId: "dup-buffered" }),
    ).toMatchObject({ outcome: "applied", blockCountAfter: 1 });

    // Puck echo and manual edit must preserve committed receipt and count.
    const echoed = structuredClone(captured.state!.editorData!);
    act(() => {
      captured.dispatch!.updateEditorData({
        dashboardId: DASH_A,
        revision: captured.state!.editorRevision,
        editorData: echoed,
      });
    });
    const edited = structuredClone(echoed);
    edited.root.props!.title = "Manual Rename";
    act(() => {
      captured.dispatch!.updateEditorData({
        dashboardId: DASH_A,
        revision: captured.state!.editorRevision,
        editorData: edited,
      });
    });

    expect(
      captured.bridge!.getReceipt?.({ epoch, pendingId: "dup-buffered" }),
    ).toMatchObject({ outcome: "applied", blockCountAfter: 1 });
    await expect(
      captured.bridge!.submit({
        dashboardId: DASH_A,
        epoch,
        pendingId: "dup-buffered",
        edit: {
          kind: "insert",
          item,
          placement: { edge: "bottom", fallback: false },
        },
        isCurrent: () => {
          return true;
        },
      }),
    ).resolves.toBe("applied");
  });

  it.each([false, true])(
    "handles direct A -> B navigation without list route (strictMode=%s)",
    async (strictMode) => {
      const captured: Captured = {};
      const wrap = (node: JSX.Element) => {
        return strictMode ? <StrictMode>{node}</StrictMode> : node;
      };
      const view = render(
        wrap(
          <DashboardEditorStateManager.Provider>
            <DashboardEditBridge pathname={`/ws/dashboards/edit/${DASH_A}`}>
              <Probe captured={captured} />
              <RegisteringChild dashboardId={DASH_A} title="Alpha" />
            </DashboardEditBridge>
          </DashboardEditorStateManager.Provider>,
        ),
      );
      await waitFor(() => {
        expect(captured.state?.activeDashboardId).toBe(DASH_A);
      });

      const epochA = captured.bridge!.getRoute().epoch;
      let renamePromise!: Promise<string>;
      act(() => {
        renamePromise = captured.bridge!.submit({
          dashboardId: DASH_A,
          epoch: epochA,
          pendingId: "rename-a",
          edit: { kind: "rename", title: "Dirty A" },
          isCurrent: () => {
            return true;
          },
        });
      });
      await expect(renamePromise).resolves.toBe("applied");
      expect(captured.state?.editorData?.root.props?.title).toBe("Dirty A");

      // Navigate directly A -> B with no intermediate list route.
      view.rerender(
        wrap(
          <DashboardEditorStateManager.Provider>
            <DashboardEditBridge pathname={`/ws/dashboards/edit/${DASH_B}`}>
              <Probe captured={captured} />
              <RegisteringChild dashboardId={DASH_B} title="Beta" />
            </DashboardEditBridge>
          </DashboardEditorStateManager.Provider>,
        ),
      );
      await waitFor(() => {
        expect(captured.state?.activeDashboardId).toBe(DASH_B);
        expect(captured.state?.editorData?.root.props?.title).toBe("Beta");
        expect(captured.state?.hasUnsavedChanges).toBe(false);
      });
      expect(captured.bridge!.getRoute().epoch).toBeGreaterThan(epochA);
    },
  );
});
