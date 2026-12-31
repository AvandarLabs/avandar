import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Extension } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { Fragment, Slice } from "@tiptap/pm/model";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { uuid } from "$/lib/uuid";
import { isDesktop } from "$/platform/isDesktop";
import { PictureFiles } from "@/clients/dataPages/pictures/PictureFiles/PictureFiles";
import { notifyError } from "@/utils/notifications/notify";
import { getDataPageBlockPosition } from "@/views/DataPageView/editor/getDataPageBlockPosition";
import { insertDataPageBlock } from "@/views/DataPageView/editor/insertDataPageBlock";
import { PageMeasure } from "@/views/DataPageView/editor/interactions/PageMeasure";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { BlockFit } from "@/views/DataPageView/layout/BlockMoves/BlockFit";
import { placeBlock } from "@/views/DataPageView/layout/BlockMoves/placeBlock";
import { MAX_ROW_COLUMNS } from "@/views/DataPageView/layout/ColumnWidths/ColumnWidths";
import { findDropTarget } from "@/views/DataPageView/layout/findDropTarget/findDropTarget";
import { createPictureUploads } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import { findPictureBlock, updatePictureBlock } from "@/views/DataPageView/pictures/updatePictureBlock/updatePictureBlock";
import overlayCss from "@/views/DataPageView/page/PageOverlays/PageOverlays.module.css";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { BlockDropTarget } from "@/views/DataPageView/layout/PageGeometry.types";
import type { BlockDrop } from "@/views/DataPageView/layout/findDropTarget/findDropTarget";
import type { PictureUploads } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { Range } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

type PictureFilesStorage = {
  uploads: PictureUploads;
  dataPageId: DataPage.Id | undefined;
  expectedAccountId: User.Id | undefined;
  pendingAdditions: Set<string>;
};

declare module "@tiptap/core" {
  interface Storage {
    pictureFiles: PictureFilesStorage;
  }
}

type Spot = { id: string; position: number };
type FileDrop = { kind: "spot"; spot: Spot } | ({ kind: "line" } & BlockDrop);
type Insertion =
  | { kind: "paste"; position: number; range: Range | undefined }
  | { kind: "spot"; spot: Spot }
  | { kind: "drop"; target: BlockDropTarget };
type Destination = {
  dataPageId: DataPage.Id;
  expectedAccountId: User.Id | undefined;
  doc: ProseMirrorNode;
  insertion: Insertion;
};
type Addition = { id: string; file: File; pictureDropId?: string };
type UploadCompletion = Parameters<PictureUploads["start"]>[0]["onStored"];

const dropKey = new PluginKey<FileDrop | null>("pictureFileDrop");

function _changePictures(content: Fragment, change: (attrs: ProseMirrorNode["attrs"]) => ProseMirrorNode["attrs"]): Fragment {
  return Fragment.from(content.content.map((node) => {
    if (node.type.name === "image") {
      return node.type.create({ ...node.attrs, ...change(node.attrs) }, null, node.marks);
    }
    return node.isLeaf || node.isTextblock ? node : node.copy(_changePictures(node.content, change));
  }));
}

function _changeSlice(slice: Slice, change: (attrs: ProseMirrorNode["attrs"]) => ProseMirrorNode["attrs"]): Slice {
  return new Slice(_changePictures(slice.content, change), slice.openStart, slice.openEnd);
}

/** The page spot that accepts a file in place. */
function _getEmptySpot(view: EditorView, event: DragEvent, uploads: PictureUploads): Spot | undefined {
  const id = event.target instanceof Element
    ? event.target.closest<HTMLElement>("[data-tile-id]")?.dataset.tileId
    : undefined;
  if (!id || uploads.get(id)?.status === "working") return undefined;
  const position = findPictureBlock(view.state.doc, id);
  return position !== undefined && view.state.doc.nodeAt(position)?.attrs.picture === null
    ? { id, position }
    : undefined;
}

function _canPlacePicture(doc: ProseMirrorNode, target: BlockDropTarget): boolean {
  const { schema } = doc.type;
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
  if (!nodeAfter || !parent.canReplaceWith(index, index + 1, schema.nodes.row!)) return false;
  const column = schema.nodes.column!.createAndFill()!;
  return BlockFit.fitBlock({ node: nodeAfter, parent: column, origin: parent }) !== undefined;
}

function _findDrop(view: EditorView, event: DragEvent, uploads: PictureUploads): FileDrop | null {
  const spot = _getEmptySpot(view, event, uploads);
  if (spot) return { kind: "spot", spot };
  const drop = findDropTarget({
    page: PageMeasure.measurePage(view),
    direction: PageMeasure.getPageDirection(view),
    pointer: { x: event.clientX, y: event.clientY },
    checkMove: (target) => _canPlacePicture(view.state.doc, target) ? "ok" : "impossible",
  });
  return drop ? { kind: "line", ...drop } : null;
}

function _setDrop(view: EditorView, drop: FileDrop | null): void {
  if (drop !== null || dropKey.getState(view.state)) view.dispatch(view.state.tr.setMeta(dropKey, drop));
}

function _dropDecorations(state: EditorState): DecorationSet | null {
  const drop = dropKey.getState(state);
  if (!drop) return null;
  if (drop.kind === "spot") {
    const { position } = drop.spot;
    const node = state.doc.nodeAt(position);
    return node ? DecorationSet.create(state.doc, [
      Decoration.node(position, position + node.nodeSize, { "data-drop-on-spot": "" }, { isPictureDropTarget: true }),
    ]) : null;
  }
  const { left, top, width, height } = drop.indicator;
  const line = Decoration.widget(0, (view) => {
    const element = view.dom.ownerDocument.createElement("div");
    element.className = overlayCss.pageOverlaysLine ?? "";
    element.setAttribute("data-drop-line", "");
    element.setAttribute("aria-hidden", "true");
    Object.assign(element.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    return element;
  }, { key: `${left},${top},${width},${height}`, ignoreSelection: true });
  return DecorationSet.create(state.doc, [line]);
}

function _capturePaste(state: EditorState): Insertion {
  const { selection } = state;
  const { $from, $to } = selection;
  const position = getDataPageBlockPosition(selection) ?? ($to.depth > 0 ? $to.before(1) : $to.pos - ($to.nodeBefore?.nodeSize ?? 0));
  const range = $from.parent.type.name === "paragraph" ? { from: $from.start(), to: $from.end() } : undefined;
  return { kind: "paste", position, range };
}

/** Finds a captured block that has survived intervening edits intact. */
function _findUnchangedBlock(doc: ProseMirrorNode, original: ProseMirrorNode): number | undefined {
  let position: number | undefined;
  let ambiguous = false;
  doc.descendants((node, pos) => {
    if (node !== original) return !ambiguous;
    ambiguous = position !== undefined;
    position = pos;
    return false;
  });
  return ambiguous ? undefined : position;
}

/** Keeps an asynchronous file gesture anchored to the block it started on. */
function _rebaseInsertion(destination: Destination, doc: ProseMirrorNode): Insertion | undefined {
  const { doc: original, insertion } = destination;
  if (doc === original) return insertion;
  if (insertion.kind === "drop") {
    const { target } = insertion;
    const position = target.type === "besideColumn" ? target.rowPosition : target.position;
    const { nodeAfter, nodeBefore } = original.resolve(position);
    const anchor = nodeAfter ?? (target.type === "insert" ? nodeBefore : null);
    if (!anchor) return undefined;
    const mapped = _findUnchangedBlock(doc, anchor);
    if (mapped === undefined) return undefined;
    return {
      kind: "drop",
      target: target.type === "besideColumn"
        ? { ...target, rowPosition: mapped }
        : { ...target, position: mapped + (nodeAfter ? 0 : anchor.nodeSize) },
    };
  }
  const position = insertion.kind === "spot" ? insertion.spot.position : insertion.position;
  const anchor = original.nodeAt(position);
  if (!anchor) return undefined;
  const mapped = _findUnchangedBlock(doc, anchor);
  if (mapped === undefined) return undefined;
  if (insertion.kind === "spot") return { kind: "spot", spot: { ...insertion.spot, position: mapped } };
  const offset = mapped - position;
  return { kind: "paste", position: mapped, range: insertion.range && { from: insertion.range.from + offset, to: insertion.range.to + offset } };
}

/** Takes the temporary add line out of a valid gesture without recording its query. */
function _prepareInsertion(view: EditorView, insertion: Insertion): Insertion {
  if (insertion.kind === "paste") {
    const { range } = insertion;
    const position = range && AddLine.prepareForChoice({ view, range });
    return position === undefined ? insertion : { ...insertion, position };
  }
  const mapping = AddLine.close({ view, discardQuery: true });
  if (!mapping) return insertion;
  if (insertion.kind === "spot") {
    return { kind: "spot", spot: { ...insertion.spot, position: mapping.map(insertion.spot.position) } };
  }
  const { target } = insertion;
  if (target.type === "besideColumn") return { kind: "drop", target: { ...target, rowPosition: mapping.map(target.rowPosition) } };
  const result = mapping.mapResult(target.position);
  return { kind: "drop", target: result.deleted ? { type: "insert", position: result.pos } : { ...target, position: result.pos } };
}

function _insertPictures(tr: Transaction, insertion: Insertion, files: readonly File[]): Addition[] {
  const added: Addition[] = [];
  let position = insertion.kind === "paste" ? insertion.position : undefined;
  for (const file of files) {
    if (added.length === 0 && insertion.kind === "spot") {
      const { id, position: spotPosition } = insertion.spot;
      const node = tr.doc.nodeAt(spotPosition);
      if (!node || node.attrs.picture !== null) return added;
      const pictureDropId = uuid();
      // The replacement gives history the original spot while storage fills its successor.
      tr.replaceWith(spotPosition, spotPosition + node.nodeSize, node.type.create({ ...node.attrs, pictureDropId }, null, node.marks));
      tr.setSelection(NodeSelection.create(tr.doc, spotPosition));
      position = spotPosition;
      added.push({ id, file, pictureDropId });
      continue;
    }
    const id = uuid();
    if (insertion.kind === "drop" && position === undefined) {
      if (!_canPlacePicture(tr.doc, insertion.target)) return added;
      const node = tr.doc.type.schema.nodes.image!.create({ id });
      position = placeBlock(tr, { target: insertion.target, node });
      tr.setSelection(NodeSelection.create(tr.doc, position));
    } else if (position !== undefined) {
      position = insertDataPageBlock(tr, { block: { type: "image", id, picture: null, alt: "" }, position });
    }
    if (position !== undefined) added.push({ file, id });
  }
  return added;
}

function _clipboardHasHtmlText(document: Document, clipboard: DataTransfer | null): boolean {
  const html = clipboard?.getData("text/html");
  if (!html) return false;
  const template = document.createElement("template");
  template.innerHTML = html;
  template.content.querySelectorAll("script, style, template, noscript").forEach((element) => { element.remove(); });
  return Boolean(template.content.textContent?.trim());
}

async function _hasSupportedType(file: File): Promise<boolean> {
  try {
    return PictureFiles.getType(new Uint8Array(await file.slice(0, 16).arrayBuffer())) !== undefined;
  } catch {
    return false;
  }
}

/** Holds the page's picture uploads and accepts file gestures in its editor. */
export const PictureFilesExtension = Extension.create<never, PictureFilesStorage>({
  name: "pictureFiles",
  priority: 1020,
  addStorage() {
    return { uploads: createPictureUploads(), dataPageId: undefined, expectedAccountId: undefined, pendingAdditions: new Set<string>() };
  },
  addProseMirrorPlugins() {
    const { storage, editor } = this;
    const uploading = new Map<string, { addition: Addition; onStored: UploadCompletion }>();
    const canAdd = (view: EditorView) => view.editable && storage.dataPageId !== undefined && !isDesktop();
    const addFiles = async (files: File[], destination: Destination) => {
      const supported = await Promise.all(files.map(_hasSupportedType));
      const { dataPageId, expectedAccountId } = destination;
      const isOpeningPage = () => storage.dataPageId === dataPageId && storage.expectedAccountId === expectedAccountId;
      if (editor.isDestroyed || !canAdd(editor.view) || !isOpeningPage()) return;
      if (supported.includes(false)) notifyError(i18n._(msg`Use a PNG, JPEG or WebP picture`));
      const valid = files.filter((_file, index) => supported[index]);
      if (!valid.length) return;
      const { view } = editor;
      const current = _rebaseInsertion(destination, view.state.doc);
      if (!current) return;
      if (current.kind === "spot" && storage.uploads.get(current.spot.id)?.status === "working") return;
      const insertion = _prepareInsertion(view, current);
      const { tr } = view.state;
      const added = _insertPictures(tr, insertion, valid);
      if (!added.length) return;
      view.dispatch(closeHistory(tr).scrollIntoView());
      for (const addition of added) {
        const { id, file, pictureDropId } = addition;
        const onStored: UploadCompletion = ({ fileId, width, height }) => {
          if (uploading.get(id)?.onStored !== onStored) return;
          uploading.delete(id);
          if (editor.isDestroyed || !canAdd(editor.view) || !isOpeningPage()) return;
          updatePictureBlock(editor, { id, changes: { picture: { fileId }, width, height }, isPartOfAdding: true, pictureDropId });
        };
        uploading.set(id, { addition, onStored });
        storage.uploads.start({ key: id, file, dataPageId, expectedAccountId, onStored });
      }
    };
    const capture = (view: EditorView, insertion: Insertion): Destination | undefined => {
      const { dataPageId, expectedAccountId } = storage;
      return dataPageId === undefined ? undefined : { dataPageId, expectedAccountId, doc: view.state.doc, insertion };
    };
    const listenForFileDrops = (view: EditorView): (() => void) => {
      const listeners = new AbortController();
      // Catch native file drops before a gadget or another node view can consume the event.
      const options = { capture: true, signal: listeners.signal };
      view.dom.addEventListener("dragover", (event) => {
        if (!event.dataTransfer?.types.includes("Files")) return;
        event.preventDefault();
        const drop = canAdd(view) ? _findDrop(view, event, storage.uploads) : null;
        event.dataTransfer.dropEffect = drop ? "copy" : "none";
        _setDrop(view, drop);
      }, options);
      view.dom.addEventListener("dragleave", (event) => {
        if (!(event.relatedTarget instanceof Node) || !view.dom.contains(event.relatedTarget)) _setDrop(view, null);
      }, options);
      view.dom.addEventListener("dragend", () => { _setDrop(view, null); }, options);
      view.dom.addEventListener("drop", (event) => {
        const { dataTransfer } = event;
        if (!dataTransfer?.types.includes("Files")) return;
        event.preventDefault();
        _setDrop(view, null);
        if (!canAdd(view)) {
          dataTransfer.dropEffect = "none";
          return;
        }
        const drop = _findDrop(view, event, storage.uploads);
        const files = Array.from(dataTransfer.files);
        if (drop && files.length > 0) {
          const destination = capture(view, drop.kind === "spot" ? drop : { kind: "drop", target: drop.target });
          if (destination) void addFiles(files, destination);
        }
        view.focus();
      }, options);
      return () => { listeners.abort(); };
    };
    return [new Plugin<FileDrop | null>({
      key: dropKey,
      state: {
        init: () => null,
        apply: (tr, current) => {
          const next = tr.getMeta(dropKey) as FileDrop | null | undefined;
          return next !== undefined ? next : tr.docChanged ? null : current;
        },
      },
      view: (editorView) => ({
        destroy: listenForFileDrops(editorView),
        update: (view, previous) => {
          if (view.state.doc === previous.doc) return;
          for (const [id, { addition, onStored }] of uploading) {
            const position = findPictureBlock(view.state.doc, id);
            const node = position === undefined ? null : view.state.doc.nodeAt(position);
            if (!node || (addition.pictureDropId !== undefined && node.attrs.pictureDropId !== addition.pictureDropId)) {
              uploading.delete(id);
              storage.uploads.discard(id, onStored);
            }
          }
        },
      }),
      props: {
        decorations: _dropDecorations,
        handleDOMEvents: {
          paste: (view, event) => {
            if (!event.clipboardData?.files.length || canAdd(view) || _clipboardHasHtmlText(view.dom.ownerDocument, event.clipboardData)) return false;
            event.preventDefault();
            return true;
          },
        },
        handlePaste: (view, event) => {
          const clipboard = event.clipboardData;
          const files = Array.from(clipboard?.files ?? []);
          if (!files.length || _clipboardHasHtmlText(view.dom.ownerDocument, clipboard)) return false;
          if (canAdd(view)) {
            const destination = capture(view, _capturePaste(view.state));
            if (destination) void addFiles(files, destination);
          }
          return true;
        },
        transformCopied: (slice) => _changeSlice(slice, () => ({ copiedFrom: storage.dataPageId ?? null, isPictureLeftBehind: false, pictureDropId: null })),
        transformPasted: (slice) => _changeSlice(slice, ({ picture, copiedFrom }) => picture !== null && "fileId" in picture && copiedFrom !== (storage.dataPageId ?? null)
          ? { copiedFrom: null, picture: null, isPictureLeftBehind: true, pictureDropId: null }
          : { copiedFrom: null, isPictureLeftBehind: false, pictureDropId: null }),
      },
    })];
  },
  onDestroy() { this.storage.uploads.destroy(); },
});
