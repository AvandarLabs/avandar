import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DataPageEditorStateManager } from "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager";
import type { AvaPageData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";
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
        state: DataPageEditorStateManager.useState(),
        dispatch: DataPageEditorStateManager.useDispatch(),
      };
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => {
        return (
          <DataPageEditorStateManager.Provider>
            {children}
          </DataPageEditorStateManager.Provider>
        );
      },
    },
  );
}

describe("DataPageEditorStateManager", () => {
  it("appends each generated block once and remounts Puck via the revision", () => {
    const { result } = renderManagerHooks();
    const block = createBlock("generated-block");

    act(() => {
      result.current.dispatch.setActiveDataPage({
        dataPageId: "data-page-id",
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
    // setActiveDataPage bumps to 1; the first append bumps to 2; the deduped
    // second append does not bump. The bump is what remounts Puck so the
    // appended block reaches the canvas and Save.
    expect(result.current.state.editorRevision).toBe(2);
  });

  it("buffers a block queued before the editor registers and flushes it on setActiveDataPage", () => {
    const { result } = renderManagerHooks();
    const block = createBlock("chat-block");

    // Chat responds before the editor mounts: editorData is still undefined.
    act(() => {
      result.current.dispatch.queuePendingBlock({
        block,
        pendingId: "pending-id",
        dataPageId: "data-page-id",
      });
    });

    // The block is buffered, not dropped, and the canvas is untouched so far.
    expect(result.current.state.editorData).toBeUndefined();
    expect(result.current.state.pendingBlocks).toHaveLength(1);

    // The editor finishes mounting and registers itself.
    act(() => {
      result.current.dispatch.setActiveDataPage({
        dataPageId: "data-page-id",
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
        dataPageId: "data-page-id",
      });
      // StrictMode dev cycle: mount → cleanup → mount.
      result.current.dispatch.setActiveDataPage({
        dataPageId: "data-page-id",
        editorData: createEditorData(),
      });
      result.current.dispatch.setActiveDataPage(undefined);
      result.current.dispatch.setActiveDataPage({
        dataPageId: "data-page-id",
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
        dataPageId: "data-page-a",
      });
      result.current.dispatch.setActiveDataPage({
        dataPageId: "data-page-b",
        editorData: createEditorData(),
      });
    });

    expect(result.current.state.editorData?.content).toEqual([]);
    expect(result.current.state.pendingBlocks).toHaveLength(0);
  });

  it("absorbs a buffered block once it appears in editor data so it does not resurrect", () => {
    const { result } = renderManagerHooks();
    const block = createBlock("chat-block");

    act(() => {
      result.current.dispatch.queuePendingBlock({
        block,
        pendingId: "pending-id",
        dataPageId: "data-page-id",
      });
      result.current.dispatch.setActiveDataPage({
        dataPageId: "data-page-id",
        editorData: createEditorData(),
      });
    });
    expect(result.current.state.pendingBlocks).toHaveLength(1);

    // Puck echoes the content back (it now owns the block).
    act(() => {
      result.current.dispatch.updateEditorData({
        root: { props: {} },
        content: [block],
      } as AvaPageData);
    });
    expect(result.current.state.pendingBlocks).toHaveLength(0);

    // The user deletes the block; it must stay gone on a later remount.
    act(() => {
      result.current.dispatch.updateEditorData(createEditorData());
      result.current.dispatch.setActiveDataPage(undefined);
      result.current.dispatch.setActiveDataPage({
        dataPageId: "data-page-id",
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
      result.current.dispatch.setActiveDataPage({
        dataPageId: "data-page-id",
        editorData: initial,
      });
      result.current.dispatch.updateEditorData(older);
      result.current.dispatch.updateEditorData(newer);
      result.current.dispatch.markSaved(older);
    });
    expect(result.current.state.hasUnsavedChanges).toBe(true);
    act(() => {
      return result.current.dispatch.markSaved(newer);
    });
    expect(result.current.state.hasUnsavedChanges).toBe(false);
    expect(result.current.state.pendingBlocks).toEqual([]);
  });

  it("does not mark unsaved changes when Puck echoes the same editor data", () => {
    const { result } = renderManagerHooks();
    const editorData = createEditorData();

    act(() => {
      result.current.dispatch.setActiveDataPage({
        dataPageId: "data-page-id",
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
});
