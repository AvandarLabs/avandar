import { startBlockDrag } from "@/views/DataPageView/editor/interactions/startBlockDrag";
import { startCanvasItemDrag } from "@/views/DataPageView/editor/interactions/startCanvasItemDrag";
import { BoxNodeView } from "@/views/DataPageView/editor/nodeViews/BoxNodeView/BoxNodeView";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type { BlockDragPreview } from "@/views/DataPageView/editor/interactions/startBlockDrag";
import type { BoxRect } from "@/views/DataPageView/layout/PageGeometry.types";
import type { EditorView } from "@tiptap/pm/view";

/** What is drawn over the page while the gap between two columns is dragged. */
export type ResizePreview = {
  /** The new widths in words, such as "2/3 and 1/3", and where they go. */
  badge: { left: number; top: number; text: string };

  /** A line down the gap while it is on a stop. */
  guide: BoxRect | undefined;
};

/** What someone is doing to the page's blocks right now. */
export type PageInteractionState = {
  drag: BlockDragPreview | undefined;

  /** The menu always acts on the selected block. */
  isMenuOpen: boolean;
  resize: ResizePreview | undefined;

  /** The latest change, for screen readers. The number tells repeats apart. */
  announcement: { id: number; text: string };
};

/** A press on the grip of the block that starts at `position`. */
type GripPress = {
  view: EditorView;
  position: number;
  event: PointerEvent;
};

/**
 * Shares what happens between the editor's own elements and React. Handles
 * drawn by either side start block drags and open the block menu here, and
 * `PageOverlays` and `BlockMenu` show the result.
 */
export type PageInteractions = {
  getSnapshot: () => PageInteractionState;
  subscribe: (listener: () => void) => () => void;

  /** Opens the block menu for the selected block. */
  openMenu: () => void;
  closeMenu: () => void;
  showResize: (resize: ResizePreview | undefined) => void;

  /** Has screen readers say what an action without a mouse has changed. */
  announce: (text: string) => void;

  /**
   * Follows a press on a block's grip. Moving drags the block, and letting go
   * without moving selects it and opens its menu.
   */
  pressGrip: (options: Readonly<GripPress>) => void;
};

const NOTHING: PageInteractionState = {
  drag: undefined,
  isMenuOpen: false,
  resize: undefined,
  announcement: { id: 0, text: "" },
};

/**
 * Takes away the line that the plus beside a block may have open, and returns
 * where a block is after that. The line is not in the undo history, so moving
 * something around it would break undo. Undefined for the line itself.
 */
function _closeAddLine(options: {
  view: EditorView;
  position: number;
}): number | undefined {
  const { view, position } = options;
  const mapped = AddLine.close({ view })?.mapResult(position);
  return mapped?.deleted ? undefined : (mapped?.pos ?? position);
}

type PressGripOptions = GripPress & {
  update: (changes: Partial<PageInteractionState>) => void;
  beginDrag: typeof startBlockDrag;
};

/** Moves a canvas item around in its area, and any other block on the page. */
function _pressGrip({
  view,
  event,
  update,
  beginDrag,
  ...press
}: Readonly<PressGripOptions>): void {
  BoxNodeView.commitFocusedTitle(view);
  const position = _closeAddLine({ view, ...press });
  if (position === undefined) {
    return;
  }
  update({ isMenuOpen: false });
  const onClick = () => {
    selectDataPageBlock(view, position);
    update({ isMenuOpen: true });
  };
  if (CanvasItems.getPlace({ doc: view.state.doc, position })) {
    startCanvasItemDrag({ view, position, event, mode: "move", onClick });
    return;
  }
  beginDrag({
    view,
    position,
    event,
    onClick,
    onPreview: (drag) => {
      update({ drag });
    },
  });
}

/** Creates the shared interaction state for one open page. */
export function createPageInteractions(
  beginDrag: typeof startBlockDrag = startBlockDrag,
): PageInteractions {
  const listeners = new Set<() => void>();
  let state = NOTHING;
  const update = (changes: Partial<PageInteractionState>) => {
    state = { ...state, ...changes };
    listeners.forEach((listener) => {
      listener();
    });
  };
  return {
    getSnapshot: () => {
      return state;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    openMenu: () => {
      update({ isMenuOpen: true });
    },
    closeMenu: () => {
      update({ isMenuOpen: false });
    },
    showResize: (resize) => {
      update(resize === undefined ? { resize } : { resize, isMenuOpen: false });
    },
    announce: (text) => {
      update({ announcement: { id: state.announcement.id + 1, text } });
    },
    pressGrip: (options) => {
      _pressGrip({ ...options, update, beginDrag });
    },
  };
}
