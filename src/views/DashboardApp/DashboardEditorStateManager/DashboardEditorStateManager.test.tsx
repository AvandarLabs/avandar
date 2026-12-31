import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { ReactNode } from "react";

function createEditorData(): AvaPageData {
  return createPartialDoubleForTest<AvaPageData>({
    root: { props: {} },
    content: [],
  });
}

function createBlock(id: string): AvaPageData["content"][number] {
  /* oxlint-disable-next-line avandar/no-double-assertion --
     the test uses a stand-in block type that is not in PBlockPropsRegistry,
     because the queue only compares block identity */
  return {
    type: "Text",
    props: { id },
  } as unknown as AvaPageData["content"][number];
}

function renderManagerHooks() {
  return renderHook(
    () => {
      return {
        state: DashboardEditorStateManager.useState(),
        dispatch: DashboardEditorStateManager.useDispatch(),
      };
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => {
        return (
          <DashboardEditorStateManager.Provider>
            {children}
          </DashboardEditorStateManager.Provider>
        );
      },
    },
  );
}

describe("DashboardEditorStateManager", () => {
  it("disarms provisional recovery on explicit Save without changing the dirty draft", () => {
    const { result } = renderManagerHooks();
    const editorData = createEditorData();
    act(() => {
      result.current.dispatch.setActiveDashboard({
        dashboardId: "dashboard-id",
        editorData,
        hasPendingSave: true,
      });
    });
    const before = result.current.state;
    expect(before.hasUnsavedChanges).toBe(true);
    expect(before.pendingRecoveryProvisional).toBe(true);
    act(() => {
      result.current.dispatch.noteExplicitSaveAttempt();
    });
    expect(result.current.state).toEqual({
      ...before,
      pendingRecoveryProvisional: false,
    });
  });

  it("appends each generated block once and remounts Puck via the revision", () => {
    const { result } = renderManagerHooks();
    const block = createBlock("generated-block");

    act(() => {
      result.current.dispatch.setActiveDashboard({
        dashboardId: "dashboard-id",
        editorData: createEditorData(),
      });
      result.current.dispatch.queuePendingBlock({
        block,
        pendingId: "pending-id",
      });
      result.current.dispatch.queuePendingBlock({
        block,
        pendingId: "pending-id",
      });
    });

    expect(result.current.state.editorData?.content).toEqual([block]);
    expect(result.current.state.hasUnsavedChanges).toBe(true);
    expect(result.current.state.appendedBlockIds).toEqual(["pending-id"]);
    // setActiveDashboard bumps to 1; the first append bumps to 2; the deduped
    // second append does not bump. The bump is what remounts Puck so the
    // appended block reaches the canvas and Save.
    expect(result.current.state.editorRevision).toBe(2);
  });

  it("buffers a block queued before the editor registers and flushes it on setActiveDashboard", () => {
    const { result } = renderManagerHooks();
    const block = createBlock("chat-block");

    // Chat responds before the editor mounts: editorData is still undefined.
    act(() => {
      result.current.dispatch.queuePendingBlock({
        block,
        pendingId: "pending-id",
        dashboardId: "dashboard-id",
      });
    });

    // The block is buffered, not dropped, and the canvas is untouched so far.
    expect(result.current.state.editorData).toBeUndefined();
    expect(result.current.state.pendingEdits).toHaveLength(1);

    // The editor finishes mounting and registers itself.
    act(() => {
      result.current.dispatch.setActiveDashboard({
        dashboardId: "dashboard-id",
        editorData: createEditorData(),
      });
    });

    // The buffered block is flushed onto the content.
    expect(result.current.state.editorData?.content).toEqual([block]);
    expect(result.current.state.appendedBlockIds).toEqual(["pending-id"]);
    expect(result.current.state.hasUnsavedChanges).toBe(true);
  });

  it("re-flushes a buffered block across a StrictMode-style unmount/remount", () => {
    const { result } = renderManagerHooks();
    const block = createBlock("chat-block");

    act(() => {
      result.current.dispatch.queuePendingBlock({
        block,
        pendingId: "pending-id",
        dashboardId: "dashboard-id",
      });
      // StrictMode dev cycle: mount → cleanup → mount.
      result.current.dispatch.setActiveDashboard({
        dashboardId: "dashboard-id",
        editorData: createEditorData(),
      });
      result.current.dispatch.setActiveDashboard(undefined);
      result.current.dispatch.setActiveDashboard({
        dashboardId: "dashboard-id",
        editorData: createEditorData(),
      });
    });

    // The block survives the cleanup and lands on the final mount's content.
    expect(result.current.state.editorData?.content).toEqual([block]);
    expect(result.current.state.appendedBlockIds).toEqual(["pending-id"]);
  });

  it("drops a buffered block that targets a different dashboard", () => {
    const { result } = renderManagerHooks();
    const block = createBlock("chat-block");

    act(() => {
      result.current.dispatch.queuePendingBlock({
        block,
        pendingId: "pending-id",
        dashboardId: "dashboard-a",
      });
      result.current.dispatch.setActiveDashboard({
        dashboardId: "dashboard-b",
        editorData: createEditorData(),
      });
    });

    expect(result.current.state.editorData?.content).toEqual([]);
    expect(result.current.state.pendingEdits).toHaveLength(0);
  });

  it("absorbs a buffered block once it appears in editor data so it does not resurrect", () => {
    const { result } = renderManagerHooks();
    const block = createBlock("chat-block");

    act(() => {
      result.current.dispatch.queuePendingBlock({
        block,
        pendingId: "pending-id",
        dashboardId: "dashboard-id",
      });
      result.current.dispatch.setActiveDashboard({
        dashboardId: "dashboard-id",
        editorData: createEditorData(),
      });
    });
    expect(result.current.state.pendingEdits).toHaveLength(1);

    // Puck echoes the content back (it now owns the block).
    act(() => {
      result.current.dispatch.updateEditorData({
        root: { props: {} },
        content: [block],
      } as AvaPageData);
    });
    expect(result.current.state.pendingEdits).toHaveLength(0);

    // The user deletes the block; it must stay gone on a later remount.
    act(() => {
      result.current.dispatch.updateEditorData(createEditorData());
      result.current.dispatch.setActiveDashboard(undefined);
      result.current.dispatch.setActiveDashboard({
        dashboardId: "dashboard-id",
        editorData: createEditorData(),
      });
    });
    expect(result.current.state.editorData?.content).toEqual([]);
  });

  it("keeps edits made after the saved snapshot unsaved", () => {
    const { result } = renderManagerHooks();
    const initial = createEditorData();
    const older = { ...initial, content: [createBlock("first")] };
    const newer = {
      ...initial,
      content: [createBlock("first"), createBlock("second")],
    };
    act(() => {
      result.current.dispatch.setActiveDashboard({
        dashboardId: "dashboard-id",
        editorData: initial,
      });
      result.current.dispatch.updateEditorData(older);
      result.current.dispatch.updateEditorData(newer);
      result.current.dispatch.markSaved({
        dashboardId: "dashboard-id",
        epoch: 0,
        savedData: older,
      });
    });
    expect(result.current.state.hasUnsavedChanges).toBe(true);
    act(() => {
      return result.current.dispatch.markSaved({
        dashboardId: "dashboard-id",
        epoch: 0,
        savedData: newer,
      });
    });
    expect(result.current.state.hasUnsavedChanges).toBe(false);
    expect(result.current.state.pendingBlocks).toEqual([]);
  });

  it("does not mark unsaved changes when Puck echoes the same editor data", () => {
    const { result } = renderManagerHooks();
    const editorData = createEditorData();

    act(() => {
      result.current.dispatch.setActiveDashboard({
        dashboardId: "dashboard-id",
        editorData,
      });
    });
    expect(result.current.state.hasUnsavedChanges).toBe(false);

    act(() => {
      result.current.dispatch.updateEditorData(
        createPartialDoubleForTest<AvaPageData>({
          root: { props: {} },
          content: [],
        }),
      );
    });

    expect(result.current.state.hasUnsavedChanges).toBe(false);
  });

  it("ignores a stale Puck echo from an earlier revision or another dashboard", () => {
    const { result } = renderManagerHooks();

    act(() => {
      result.current.dispatch.setActiveDashboard({
        dashboardId: "dashboard-id",
        editorData: createPartialDoubleForTest<AvaPageData>({
          root: { props: { title: "Before" } },
          content: [],
        }),
      });
      result.current.dispatch.queuePendingEdit({
        dashboardId: "dashboard-id",
        pendingId: "rename-1",
        edit: { kind: "rename", title: "After" },
      });
    });

    const latestRevision = result.current.state.editorRevision;
    expect(result.current.state.editorData?.root.props?.title).toBe("After");

    act(() => {
      result.current.dispatch.updateEditorData({
        dashboardId: "dashboard-id",
        revision: latestRevision - 1,
        editorData: createPartialDoubleForTest<AvaPageData>({
          root: { props: { title: "Stale Echo" } },
          content: [],
        }),
      });
      result.current.dispatch.updateEditorData({
        dashboardId: "other-dashboard",
        revision: latestRevision,
        editorData: createPartialDoubleForTest<AvaPageData>({
          root: { props: { title: "Other Echo" } },
          content: [],
        }),
      });
    });

    expect(result.current.state.editorData?.root.props?.title).toBe("After");
  });

  it("keeps later edits dirty when an earlier markSaved completes", () => {
    const { result } = renderManagerHooks();
    const initial = createPartialDoubleForTest<AvaPageData>({
      root: { props: { title: "First" } },
      content: [],
    });
    const newer = createPartialDoubleForTest<AvaPageData>({
      root: { props: { title: "Second" } },
      content: [],
    });

    act(() => {
      result.current.dispatch.setActiveDashboard({
        dashboardId: "dashboard-id",
        editorData: initial,
      });
      result.current.dispatch.updateEditorData(newer);
      result.current.dispatch.markSaved({
        dashboardId: "dashboard-id",
        epoch: 1,
        savedData: initial,
      });
    });

    expect(result.current.state.hasUnsavedChanges).toBe(true);
  });
});
