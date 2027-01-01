import { PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { PageMeasure } from "@/views/DataPageView/editor/interactions/PageMeasure";
import { BlockFit } from "@/views/DataPageView/layout/BlockMoves/BlockFit";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import { MAX_ROW_COLUMNS } from "@/views/DataPageView/layout/ColumnWidths/ColumnWidths";
import { findDropTarget } from "@/views/DataPageView/layout/findDropTarget/findDropTarget";
import overlayCss from "@/views/DataPageView/page/PageOverlays/PageOverlays.module.css";
import { PictureBlockUpdates } from "@/views/DataPageView/pictures/PictureBlockUpdates/PictureBlockUpdates";
import type { PictureFileUploads } from "./createPictureFileUploads";
import type { BlockDrop } from "@/views/DataPageView/layout/findDropTarget/findDropTarget";
import type { BlockDropTarget } from "@/views/DataPageView/layout/PageGeometry.types";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState, StateField } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/** Gives PictureFileInsertion the ID and position of the spot to fill. */
export type PictureDropSpot = { id: string; position: number };

/** A highlighted picture spot or a line indicating where files will land. */
export type PictureFileDropTarget =
  | { kind: "spot"; spot: PictureDropSpot }
  | ({ kind: "line" } & BlockDrop);

type DropArea = {
  view: EditorView;
  atEnd: boolean;
  uploads: PictureFileUploads;
};

const dropKey = new PluginKey<PictureFileDropTarget | null>("pictureFileDrop");

const dropState: StateField<PictureFileDropTarget | null> = {
  init: () => {
    return null;
  },
  apply: (tr, current) => {
    const nextDrop = tr.getMeta(dropKey) as
      | PictureFileDropTarget
      | null
      | undefined;
    return nextDrop !== undefined ? nextDrop : tr.docChanged ? null : current;
  },
};

function _getEmptySpot({
  view,
  event,
  uploads,
}: {
  view: EditorView;
  event: DragEvent;
  uploads: PictureFileUploads;
}): PictureDropSpot | undefined {
  const id =
    event.target instanceof Element
      ? event.target.closest<HTMLElement>("[data-tile-id]")?.dataset.tileId
      : undefined;
  if (!id || uploads.isWorking(id)) {
    return undefined;
  }
  const position = PictureBlockUpdates.findById(view.state.doc, id);
  return position !== undefined &&
    view.state.doc.nodeAt(position)?.attrs.picture === null
    ? { id, position }
    : undefined;
}

function _canPlacePicture({
  doc,
  target,
}: {
  doc: ProseMirrorNode;
  target: BlockDropTarget;
}): boolean {
  const { schema } = doc.type;
  if (target.type === "canvas") {
    return doc.nodeAt(target.position)?.type.name === "canvasArea";
  }
  if (target.type === "besideColumn") {
    const row = doc.nodeAt(target.rowPosition);
    return row?.type.name === "row" && row.childCount < MAX_ROW_COLUMNS;
  }
  const resolved = doc.resolve(target.position);
  const { parent, nodeAfter } = resolved;
  const index = resolved.index();
  if (target.type === "insert") {
    return parent.canReplaceWith(index, index, schema.nodes.image!);
  }
  if (
    !nodeAfter ||
    !parent.canReplaceWith(index, index + 1, schema.nodes.row!)
  ) {
    return false;
  }
  const column = schema.nodes.column!.createAndFill()!;
  return (
    BlockFit.fitBlock({ node: nodeAfter, parent: column, origin: parent }) !==
    undefined
  );
}

function _findDrop({
  context,
  event,
}: {
  context: DropArea;
  event: DragEvent;
}): PictureFileDropTarget | null {
  const { view, uploads, atEnd } = context;
  const spot = atEnd ? undefined : _getEmptySpot({ view, event, uploads });
  if (spot) {
    return { kind: "spot", spot };
  }
  const page = PageMeasure.measurePage(view);
  const last = page.lines.at(-1);
  const y =
    atEnd && last ? last.rect.top + last.rect.height + 1 : event.clientY;
  const drop = findDropTarget({
    page,
    itemSize: CanvasItems.getNewSize(view.state.schema.nodes.image!.create()),
    direction: PageMeasure.getPageDirection(view),
    pointer: { x: event.clientX, y },
    checkMove: (target) => {
      return _canPlacePicture({ doc: view.state.doc, target })
        ? "ok"
        : "impossible";
    },
  });
  return drop ? { kind: "line", ...drop } : null;
}

function _setDrop({
  view,
  drop,
}: {
  view: EditorView;
  drop: PictureFileDropTarget | null;
}): void {
  if (drop !== null || dropKey.getState(view.state)) {
    view.dispatch(view.state.tr.setMeta(dropKey, drop));
  }
}

function _getDecorations(state: EditorState): DecorationSet | null {
  const drop = dropKey.getState(state);
  if (drop?.kind !== "spot") {
    return null;
  }
  const { position } = drop.spot;
  const node = state.doc.nodeAt(position);
  return node
    ? DecorationSet.create(state.doc, [
        Decoration.node(
          position,
          position + node.nodeSize,
          { "data-drop-on-spot": "" },
          { isPictureDropTarget: true },
        ),
      ])
    : null;
}

function _createLine(view: EditorView): HTMLElement {
  const line = view.dom.ownerDocument.createElement("div");
  line.className = overlayCss.pageOverlaysLine ?? "";
  line.setAttribute("data-drop-line", "");
  line.setAttribute("aria-hidden", "true");
  return line;
}

function _updateLine({
  view,
  line,
}: {
  view: EditorView;
  line: HTMLElement;
}): void {
  const drop = dropKey.getState(view.state);
  if (drop?.kind !== "line" || drop.target.type === "canvas") {
    line.remove();
    return;
  }
  const { left, top, width, height } = drop.indicator;
  Object.assign(line.style, {
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
  });
  if (!line.isConnected) {
    view.dom.ownerDocument.body.append(line);
  }
}

function _getFileTransfer({
  context,
  event,
}: {
  context: DropArea;
  event: DragEvent;
}): DataTransfer | undefined {
  const { view, atEnd } = context;
  if (
    atEnd &&
    event.target instanceof Node &&
    view.dom.contains(event.target)
  ) {
    return undefined;
  }
  return event.dataTransfer?.types.includes("Files")
    ? event.dataTransfer
    : undefined;
}

function _onDragOver({
  context,
  event,
}: {
  context: DropArea;
  event: DragEvent;
}): void {
  const dataTransfer = _getFileTransfer({ context, event });
  if (!dataTransfer) {
    return;
  }
  const { view, uploads } = context;
  event.preventDefault();
  const drop = uploads.canAdd(view) ? _findDrop({ context, event }) : null;
  dataTransfer.dropEffect = drop ? "copy" : "none";
  _setDrop({ view, drop });
}

function _onDrop({
  context,
  event,
}: {
  context: DropArea;
  event: DragEvent;
}): void {
  const dataTransfer = _getFileTransfer({ context, event });
  if (!dataTransfer) {
    return;
  }
  const { view, uploads, atEnd } = context;
  event.preventDefault();
  _setDrop({ view, drop: null });
  if (!uploads.canAdd(view)) {
    dataTransfer.dropEffect = "none";
    return;
  }
  // Focusing the editor can synchronously commit an inline picture description.
  view.focus();
  const drop = uploads.canAdd(view) ? _findDrop({ context, event }) : null;
  const files = Array.from(dataTransfer.files);
  if (drop && files.length > 0) {
    uploads.addFiles({
      files,
      view,
      insertion:
        drop.kind === "spot"
          ? drop
          : { kind: "drop", target: drop.target, useBlankEnd: atEnd },
    });
  }
}

function _listen({
  view,
  area,
  uploads,
}: {
  view: EditorView;
  area: HTMLElement;
  uploads: PictureFileUploads;
}): () => void {
  const listeners = new AbortController();
  const context = { view, uploads, atEnd: area !== view.dom };
  // Catch native file drops before a gadget or another node view consumes them.
  const options = { capture: true, signal: listeners.signal };
  const onDragOver = (event: DragEvent) => {
    _onDragOver({ context, event });
  };
  const onDragLeave = (event: DragEvent) => {
    if (
      !(event.relatedTarget instanceof Node) ||
      !area.contains(event.relatedTarget)
    ) {
      _setDrop({ view, drop: null });
    }
  };
  const onDragEnd = () => {
    _setDrop({ view, drop: null });
  };
  const onDrop = (event: DragEvent) => {
    _onDrop({ context, event });
  };
  area.addEventListener("dragover", onDragOver, options);
  area.addEventListener("dragleave", onDragLeave, options);
  area.addEventListener("dragend", onDragEnd, options);
  area.addEventListener("drop", onDrop, options);
  return () => {
    listeners.abort();
  };
}

/**
 * Routes native file drops for PictureFilesExtension and gives
 * PictureFileInsertion the same layout check at commit time.
 */
export const PictureFileDrop = {
  /** Identifies the plugin state used by drag events and editor decorations. */
  key: dropKey,

  /** Tracks the active target until another drag event or document edit. */
  state: dropState,

  /** Checks whether a picture can fit at the target in the current document. */
  canPlacePicture: _canPlacePicture,

  /** Marks an empty picture spot while it is the active file drop target. */
  getDecorations: _getDecorations,

  /** Creates the editor's viewport insertion line. */
  createLine: _createLine,

  /** Draws or hides the insertion line outside the page's block layout. */
  updateLine: _updateLine,

  /** Listens for file drags on the editor root or its enclosing body. */
  listen: _listen,
};
