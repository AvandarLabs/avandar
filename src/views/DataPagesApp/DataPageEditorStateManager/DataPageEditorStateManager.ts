import { propEq } from "@avandar/utils";
import { createAppStateManager } from "@/lib/utils/state/createAppStateManager/createAppStateManager";
import { hasBlockIdInDocument } from "@/views/DataPagesApp/AvaPage/pblocks/buildPendingDataPageBlock/inspectDocumentForMapCardHelpers";
import type { AvaPageData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";

/** Public type for data page editor pending block. */
export type DataPageEditorPendingBlock = {
  /**
   * The block payload to append to the active data page's content. We carry
   * the raw `unknown` shape because Puck doesn't expose a fully-typed
   * "ContentItem" type in our @puckeditor/core version.
   */
  block: AvaPageData["content"][number];
  /** Stable id from the LLM so duplicate emits can be de-duplicated. */
  pendingId: string;
  /**
   * The data page this block was generated for (from the chat page context).
   * Lets a block queued before the editor registers be flushed onto the
   * correct data page and dropped when a different data page becomes active.
   * `undefined` means "whatever data page is active", which preserves the
   * behavior of callers that don't know the id.
   */
  dataPageId?: string | undefined;
};

/** Public type for data page editor app state. */
export type DataPageEditorAppState = {
  /**
   * Set only when a data page editor is currently mounted. The chat panel
   * reads this to decide whether it can offer the "add block" tool to the
   * model and to attach the right metadata to the LLM call.
   */
  activeDataPageId: string | undefined;

  /** Current in-memory Puck data for the active editor. */
  editorData: AvaPageData | undefined;

  /** Changes not yet persisted to the data page record. */
  hasUnsavedChanges: boolean;

  /** Revision used to remount Puck when a different data page is loaded. */
  editorRevision: number;

  /** Generated block ids already appended to the active data page. */
  appendedBlockIds: readonly string[];

  /**
   * Chat-generated blocks that arrived before the editor was ready to receive
   * them (e.g. the heavy Puck editor route is still mounting, so
   * `setActiveDataPage` has not run yet). They are held here instead of being
   * dropped, and flushed onto the content the moment the matching data page
   * registers itself as active. Kept across the register cycle (including
   * React StrictMode's mount → unmount → mount) so the flushed block is not
   * lost, and cleared per-block once it is absorbed into `editorData`.
   */
  pendingBlocks: readonly DataPageEditorPendingBlock[];
};

const INITIAL_STATE: DataPageEditorAppState = {
  activeDataPageId: undefined,
  editorData: undefined,
  hasUnsavedChanges: false,
  editorRevision: 0,
  appendedBlockIds: [],
  pendingBlocks: [],
};

/**
 * True when two JSON-like values have the same structure and primitive
 * values.
 */
function _areJsonValuesEqual({
  left,
  right,
}: {
  left: unknown;
  right: unknown;
}): boolean {
  if (Object.is(left, right)) {
    return true;
  }
  if (left === null || right === null || typeof left !== typeof right) {
    return false;
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((item, index) => {
        return _areJsonValuesEqual({ left: item, right: right[index] });
      })
    );
  }
  if (typeof left !== "object" || typeof right !== "object") {
    return false;
  }
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftRecord);
  if (leftKeys.length !== Object.keys(rightRecord).length) {
    return false;
  }
  return leftKeys.every((key) => {
    return (
      Object.prototype.hasOwnProperty.call(rightRecord, key) &&
      _areJsonValuesEqual({
        left: leftRecord[key],
        right: rightRecord[key],
      })
    );
  });
}

/** Reads the stable Puck content-item id used to de-duplicate blocks. */
function _getBlockId(
  block: AvaPageData["content"][number],
): string | undefined {
  const id: unknown = (block as { props?: { id?: unknown } }).props?.id;
  return typeof id === "string" ? id : undefined;
}

/** True when `content` already contains a block with the given id. */
function _contentHasBlockId({
  content,
  blockId,
}: {
  content: AvaPageData["content"] | undefined;
  blockId: string | undefined;
}): boolean {
  if (!content || blockId === undefined) {
    return false;
  }
  return content.some((item) => {
    return _getBlockId(item) === blockId;
  });
}

/**
 * Appends the given pending blocks onto `content`, skipping any whose stable id
 * is already present anywhere in `editorData` (including nested slots/zones).
 * Returns the merged content and the list of pending ids that were applied.
 */
function _mergePendingBlocks(options: {
  editorData: AvaPageData;
  pendingBlocks: readonly DataPageEditorPendingBlock[];
}): {
  content: AvaPageData["content"];
  appliedPendingIds: string[];
} {
  // De-dup reads the full document and growing content: push onto one
  // accumulator (O(n)) rather than spreading it each step.
  const content = [...(options.editorData.content ?? [])];
  options.pendingBlocks.forEach((pending) => {
    const blockId = _getBlockId(pending.block);
    const alreadyInDocument =
      hasBlockIdInDocument({ document: options.editorData, blockId }) ||
      _contentHasBlockId({ content, blockId });
    if (!alreadyInDocument) {
      content.push(pending.block);
    }
  });
  const appliedPendingIds = options.pendingBlocks.map((pending) => {
    return pending.pendingId;
  });
  return { content, appliedPendingIds };
}

/**
 * Workspace-scoped state for the currently-active data page editor. Lets the
 * chat panel push generated P-blocks into the data page without depending on
 * the editor instance directly. Mounted at the WorkspaceLayout so any
 * data page route can populate it.
 */
export const DataPageEditorStateManager = createAppStateManager({
  name: "DataPageEditor",
  initialState: INITIAL_STATE,
  actions: {
    /**
     * Register the data page whose editor is currently visible. Called by
     * `DataPageEditorView` on mount and on data page id change.
     *
     * Flushes any `pendingBlocks` targeting this data page onto the initial
     * content so a block generated by chat before the editor finished mounting
     * still reaches the canvas. Pending blocks for a *different* data page are
     * dropped here; pending blocks are retained across an `undefined`
     * (unmount / StrictMode cleanup) transition so the following remount can
     * re-flush them.
     */
    setActiveDataPage: (
      state: DataPageEditorAppState,
      activeDataPage:
        | { dataPageId: string; editorData: AvaPageData }
        | undefined,
    ): DataPageEditorAppState => {
      if (state.activeDataPageId === activeDataPage?.dataPageId) {
        return state;
      }

      if (!activeDataPage) {
        return {
          ...state,
          activeDataPageId: undefined,
          editorData: undefined,
          hasUnsavedChanges: false,
          editorRevision: state.editorRevision + 1,
          appendedBlockIds: [],
          // Keep pending blocks: an `undefined` transition is either a
          // StrictMode cleanup (immediately followed by a remount) or a real
          // unmount. In both cases the next data page's `setActiveDataPage`
          // decides what to keep, so nothing is lost here.
        };
      }

      const pendingForThisDataPage = state.pendingBlocks.filter((pending) => {
        return (
          pending.dataPageId === undefined ||
          pending.dataPageId === activeDataPage.dataPageId
        );
      });
      const { content, appliedPendingIds } = _mergePendingBlocks({
        editorData: activeDataPage.editorData,
        pendingBlocks: pendingForThisDataPage,
      });

      return {
        ...state,
        activeDataPageId: activeDataPage.dataPageId,
        editorData: { ...activeDataPage.editorData, content },
        hasUnsavedChanges: appliedPendingIds.length > 0,
        editorRevision: state.editorRevision + 1,
        appendedBlockIds: appliedPendingIds,
        // Retain only the pending blocks for this data page; a block queued for
        // a different data page is no longer relevant once we switch.
        pendingBlocks: pendingForThisDataPage,
      };
    },

    /**
     * Append a generated block to the active editor's Puck data and bump
     * `editorRevision`. Puck seeds its internal store from the `data` prop only
     * on mount, so appending to `editorData` alone would not reach the canvas
     * or Save (both read Puck's store). Bumping the revision remounts Puck
     * with the appended block, keeping the two in agreement: an appended block
     * is both visible on the canvas and persisted by Save.
     *
     * If the editor has not registered yet (`editorData` is still `undefined`),
     * the block is buffered in `pendingBlocks` instead of being dropped, and
     * `setActiveDataPage` flushes it once the editor mounts.
     */
    queuePendingBlock: (
      state: DataPageEditorAppState,
      block: DataPageEditorPendingBlock,
    ): DataPageEditorAppState => {
      const alreadyAppended = state.appendedBlockIds.includes(block.pendingId);
      const alreadyBuffered = state.pendingBlocks.some(
        propEq("pendingId", block.pendingId),
      );
      if (alreadyAppended || alreadyBuffered) {
        return state;
      }

      const targetsActiveDataPage =
        block.dataPageId === undefined ||
        block.dataPageId === state.activeDataPageId;

      // Fast path: the editor is registered and this block targets it, so
      // append directly and remount Puck via the revision bump unless a block
      // with the same stable id already exists anywhere in the document.
      if (state.editorData && targetsActiveDataPage) {
        const blockId = _getBlockId(block.block);
        if (hasBlockIdInDocument({ document: state.editorData, blockId })) {
          return {
            ...state,
            appendedBlockIds: [...state.appendedBlockIds, block.pendingId],
          };
        }
        return {
          ...state,
          editorData: {
            ...state.editorData,
            content: [...(state.editorData.content ?? []), block.block],
          },
          hasUnsavedChanges: true,
          editorRevision: state.editorRevision + 1,
          appendedBlockIds: [...state.appendedBlockIds, block.pendingId],
        };
      }

      // The editor is not ready (or the block targets a not-yet-active
      // data page). Buffer it so `setActiveDataPage` can flush it on mount.
      return {
        ...state,
        pendingBlocks: [...state.pendingBlocks, block],
      };
    },

    /**
     * Replace the active Puck data after an editor interaction. Puck also
     * echoes data on load after `resolveData`; that echo is not an edit, so
     * structurally equal payloads keep `hasUnsavedChanges` as-is.
     */
    updateEditorData: (
      state: DataPageEditorAppState,
      editorData: AvaPageData,
    ): DataPageEditorAppState => {
      // Absorb: once a buffered block is present in the editor's own data it is
      // owned by Puck, so drop it from the buffer to prevent it re-appearing on
      // a later remount (e.g. after the user deletes it).
      const remainingPending = state.pendingBlocks.filter((pending) => {
        const blockId = _getBlockId(pending.block);
        return !hasBlockIdInDocument({ document: editorData, blockId });
      });
      const pendingUnchanged =
        remainingPending.length === state.pendingBlocks.length;
      if (_areJsonValuesEqual({ left: state.editorData, right: editorData })) {
        return pendingUnchanged
          ? state
          : { ...state, pendingBlocks: remainingPending };
      }
      return {
        ...state,
        editorData,
        hasUnsavedChanges: true,
        pendingBlocks: remainingPending,
      };
    },

    /** Mark the current editor data as persisted. */
    markSaved: (
      state: DataPageEditorAppState,
      savedEditorData: AvaPageData | undefined,
    ): DataPageEditorAppState => {
      if (state.editorData !== savedEditorData) {
        return state;
      }
      // Everything mounted has been persisted, so any remaining buffered blocks
      // are now saved too (or belong to a data page we're not editing).
      return { ...state, hasUnsavedChanges: false, pendingBlocks: [] };
    },
  },
});
