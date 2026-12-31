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
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import overlayCss from "@/views/DataPageView/page/PageOverlays/PageOverlays.module.css";
import { createPictureUploads } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import {
  findPictureBlock,
  updatePictureBlock,
} from "@/views/DataPageView/pictures/updatePictureBlock/updatePictureBlock";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { PictureUploadToken } from "@/views/DataPageView/document/blockAdapters/ImageBlockAdapter";
import type { BlockDrop } from "@/views/DataPageView/layout/findDropTarget/findDropTarget";
import type { BlockDropTarget } from "@/views/DataPageView/layout/PageGeometry.types";
import type { PictureUploads } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { DataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";
import type { Range } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState, Selection, Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/** Identifies the saved page and account for a newly created editor. */
export type PictureFilesOptions = {
  dataPageId: DataPage.Id | undefined;
  expectedAccountId: User.Id | undefined;
};

type PictureFilesStorage = {
  uploads: PictureUploads;
  dataPageId: DataPage.Id | undefined;
  expectedAccountId: User.Id | undefined;
  getSavingStatus?: () => DataPageSaving["status"];
  listenForBodyFileDrops?: (body: HTMLElement) => () => void;
  /**
   * Lets the opening input offer file gestures before trying rich or plain
   * text.
   */
  pasteAtPageStart?: (event: ClipboardEvent, onInserted: () => void) => boolean;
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
  | {
      kind: "paste";
      position: number;
      range: Range | undefined;
      beforeBlock?: true;
    }
  | { kind: "spot"; spot: Spot }
  | { kind: "drop"; target: BlockDropTarget; useBlankEnd?: boolean };
type Destination = {
  dataPageId: DataPage.Id;
  expectedAccountId: User.Id | undefined;
  doc: ProseMirrorNode;
  selection: Selection;
  insertion: Insertion;
  onInserted?: () => void;
};
type Addition = { id: string; file: File; token: PictureUploadToken };
type UploadIntent = Omit<Addition, "token"> &
  Pick<Destination, "dataPageId" | "expectedAccountId">;
type UploadCompletion = Parameters<PictureUploads["start"]>[0]["onStored"];

const dropKey = new PluginKey<FileDrop | null>("pictureFileDrop");

function _changePictures(
  content: Fragment,
  change: (attrs: ProseMirrorNode["attrs"]) => ProseMirrorNode["attrs"],
): Fragment {
  return Fragment.from(
    content.content.map((node) => {
      if (node.type.name === "image") {
        return node.type.create(
          { ...node.attrs, ...change(node.attrs) },
          null,
          node.marks,
        );
      }
      return node.isLeaf || node.isTextblock
        ? node
        : node.copy(_changePictures(node.content, change));
    }),
  );
}

function _changeSlice(
  slice: Slice,
  change: (attrs: ProseMirrorNode["attrs"]) => ProseMirrorNode["attrs"],
): Slice {
  return new Slice(
    _changePictures(slice.content, change),
    slice.openStart,
    slice.openEnd,
  );
}

/** The page spot that accepts a file in place. */
function _getEmptySpot(
  view: EditorView,
  event: DragEvent,
  uploads: PictureUploads,
): Spot | undefined {
  const id =
    event.target instanceof Element
      ? event.target.closest<HTMLElement>("[data-tile-id]")?.dataset.tileId
      : undefined;
  if (!id || uploads.get(id)?.status === "working") {
    return undefined;
  }
  const position = findPictureBlock(view.state.doc, id);
  return position !== undefined &&
    view.state.doc.nodeAt(position)?.attrs.picture === null
    ? { id, position }
    : undefined;
}

function _canPlacePicture(
  doc: ProseMirrorNode,
  target: BlockDropTarget,
): boolean {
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

function _findDrop(
  view: EditorView,
  event: DragEvent,
  uploads: PictureUploads,
  atEnd: boolean,
): FileDrop | null {
  const spot = atEnd ? undefined : _getEmptySpot(view, event, uploads);
  if (spot) {
    return { kind: "spot", spot };
  }
  const page = PageMeasure.measurePage(view);
  const last = page.lines.at(-1);
  const y =
    atEnd && last ? last.rect.top + last.rect.height + 1 : event.clientY;
  const drop = findDropTarget({
    page,
    direction: PageMeasure.getPageDirection(view),
    pointer: { x: event.clientX, y },
    checkMove: (target) => {
      return _canPlacePicture(view.state.doc, target) ? "ok" : "impossible";
    },
  });
  return drop ? { kind: "line", ...drop } : null;
}

function _setDrop(view: EditorView, drop: FileDrop | null): void {
  if (drop !== null || dropKey.getState(view.state)) {
    view.dispatch(view.state.tr.setMeta(dropKey, drop));
  }
}

function _dropDecorations(state: EditorState): DecorationSet | null {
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

/**
 * Draws the insertion line in viewport coordinates without changing the page's
 * block layout.
 */
function _updateDropLine(view: EditorView, element: HTMLElement): void {
  const drop = dropKey.getState(view.state);
  if (drop?.kind !== "line") {
    element.remove();
    return;
  }
  const { left, top, width, height } = drop.indicator;
  Object.assign(element.style, {
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
  });
  if (!element.isConnected) {
    view.dom.ownerDocument.body.append(element);
  }
}

function _capturePaste(state: EditorState): Insertion {
  const { selection } = state;
  const { $from, $to } = selection;
  const position =
    getDataPageBlockPosition(selection) ??
    ($to.depth > 0 ? $to.before(1) : $to.pos - ($to.nodeBefore?.nodeSize ?? 0));
  const range =
    $from.parent.type.name === "paragraph"
      ? { from: $from.start(), to: $from.end() }
      : undefined;
  return { kind: "paste", position, range };
}

/** Finds a captured block that has survived intervening edits intact. */
function _findUnchangedBlock(
  doc: ProseMirrorNode,
  original: ProseMirrorNode,
): number | undefined {
  let position: number | undefined;
  let ambiguous = false;
  doc.descendants((node, pos) => {
    if (node !== original) {
      return !ambiguous;
    }
    ambiguous = position !== undefined;
    position = pos;
    return false;
  });
  return ambiguous ? undefined : position;
}

/** Keeps an asynchronous file gesture anchored to the block it started on. */
function _rebaseInsertion(
  destination: Destination,
  doc: ProseMirrorNode,
): Insertion | undefined {
  const { doc: original, insertion } = destination;
  if (doc === original) {
    return insertion;
  }
  if (insertion.kind === "drop") {
    const { target } = insertion;
    const position =
      target.type === "besideColumn" ? target.rowPosition : target.position;
    const { nodeAfter, nodeBefore } = original.resolve(position);
    const anchor = nodeAfter ?? (target.type === "insert" ? nodeBefore : null);
    if (!anchor) {
      return undefined;
    }
    const mapped = _findUnchangedBlock(doc, anchor);
    if (mapped === undefined) {
      return undefined;
    }
    return {
      ...insertion,
      target:
        target.type === "besideColumn"
          ? { ...target, rowPosition: mapped }
          : { ...target, position: mapped + (nodeAfter ? 0 : anchor.nodeSize) },
    };
  }
  const position =
    insertion.kind === "spot" ? insertion.spot.position : insertion.position;
  const anchor = original.nodeAt(position);
  if (!anchor) {
    return undefined;
  }
  const mapped = _findUnchangedBlock(doc, anchor);
  if (mapped === undefined) {
    return undefined;
  }
  if (insertion.kind === "spot") {
    return { kind: "spot", spot: { ...insertion.spot, position: mapped } };
  }
  const offset = mapped - position;
  return {
    ...insertion,
    position: mapped,
    range: insertion.range && {
      from: insertion.range.from + offset,
      to: insertion.range.to + offset,
    },
  };
}

/**
 * Takes the temporary add line out of a valid gesture without recording its
 * query.
 */
function _prepareInsertion(view: EditorView, insertion: Insertion): Insertion {
  if (insertion.kind === "paste") {
    const { range } = insertion;
    const position = range && AddLine.prepareForChoice({ view, range });
    return position === undefined ? insertion : { ...insertion, position };
  }
  const mapping = AddLine.close({ view, discardQuery: true });
  if (!mapping) {
    return insertion;
  }
  if (insertion.kind === "spot") {
    return {
      kind: "spot",
      spot: {
        ...insertion.spot,
        position: mapping.map(insertion.spot.position),
      },
    };
  }
  const { target } = insertion;
  if (target.type === "besideColumn") {
    return {
      ...insertion,
      target: { ...target, rowPosition: mapping.map(target.rowPosition) },
    };
  }
  const result = mapping.mapResult(target.position);
  return {
    ...insertion,
    target: result.deleted
      ? { type: "insert", position: result.pos }
      : { ...target, position: result.pos },
  };
}

function _insertPictures(
  tr: Transaction,
  insertion: Insertion,
  files: readonly File[],
): Addition[] {
  const added: Addition[] = [];
  let position =
    insertion.kind === "paste" && !insertion.beforeBlock
      ? insertion.position
      : undefined;
  const target =
    insertion.kind === "drop"
      ? insertion.target
      : insertion.kind === "paste" && insertion.beforeBlock
        ? { type: "insert" as const, position: insertion.position }
        : undefined;
  const last = tr.doc.lastChild;
  if (
    insertion.kind === "drop" &&
    insertion.useBlankEnd &&
    insertion.target.type === "insert" &&
    insertion.target.position === tr.doc.content.size &&
    last?.type.name === "paragraph" &&
    last.content.size === 0
  ) {
    position = tr.doc.content.size - last.nodeSize;
  }
  for (const file of files) {
    if (added.length === 0 && insertion.kind === "spot") {
      const { id, position: spotPosition } = insertion.spot;
      const node = tr.doc.nodeAt(spotPosition);
      if (!node || node.attrs.picture !== null) {
        return added;
      }
      const token = { id: uuid() };
      // The replacement gives history the original spot while storage fills its
      // successor.
      tr.replaceWith(
        spotPosition,
        spotPosition + node.nodeSize,
        node.type.create(
          { ...node.attrs, pictureUploadToken: token },
          null,
          node.marks,
        ),
      );
      tr.setSelection(NodeSelection.create(tr.doc, spotPosition));
      position = spotPosition;
      added.push({ id, file, token });
      continue;
    }
    const id = uuid();
    const token = { id };
    if (target && position === undefined) {
      if (!_canPlacePicture(tr.doc, target)) {
        return added;
      }
      const node = tr.doc.type.schema.nodes.image!.create({
        id,
        pictureUploadToken: token,
      });
      position = placeBlock(tr, { target, node });
      tr.setSelection(NodeSelection.create(tr.doc, position));
    } else if (position !== undefined) {
      position = insertDataPageBlock(tr, {
        block: { type: "image", id, picture: null, alt: "" },
        position,
      });
      if (position !== undefined) {
        setBlockAttributes(tr, {
          position,
          attributes: { pictureUploadToken: token },
        });
      }
    }
    if (position !== undefined) {
      added.push({ file, id, token });
    }
  }
  return added;
}

function _clipboardHasHtmlText(
  document: Document,
  clipboard: DataTransfer | null,
): boolean {
  const html = clipboard?.getData("text/html");
  if (!html) {
    return false;
  }
  const template = document.createElement("template");
  template.innerHTML = html;
  template.content
    .querySelectorAll("script, style, template, noscript")
    .forEach((element) => {
      element.remove();
    });
  return Boolean(template.content.textContent?.trim());
}

async function _hasSupportedType(file: File): Promise<boolean> {
  try {
    return (
      PictureFiles.getType(
        new Uint8Array(await file.slice(0, 16).arrayBuffer()),
      ) !== undefined
    );
  } catch {
    return false;
  }
}

/** Holds the page's picture uploads and accepts file gestures in its editor. */
export const PictureFilesExtension = Extension.create<
  PictureFilesOptions,
  PictureFilesStorage
>({
  name: "pictureFiles",
  priority: 1020,
  addOptions() {
    return { dataPageId: undefined, expectedAccountId: undefined };
  },
  addStorage() {
    return {
      uploads: createPictureUploads(),
      dataPageId: this.options.dataPageId,
      expectedAccountId: this.options.expectedAccountId,
      pendingAdditions: new Set<string>(),
    };
  },
  addProseMirrorPlugins() {
    const { storage, editor } = this;
    // The document and its history hold the token, so abandoning history
    // releases its file.
    const intents = new WeakMap<PictureUploadToken, UploadIntent>();
    const uploading = new Map<
      string,
      { token: PictureUploadToken; onStored: UploadCompletion }
    >();
    const canAdd = (view: EditorView) => {
      const status = storage.getSavingStatus?.();
      return (
        view.editable &&
        status !== "stale" &&
        status !== "refused" &&
        storage.dataPageId !== undefined &&
        !isDesktop()
      );
    };
    const isOpeningPage = ({
      dataPageId,
      expectedAccountId,
    }: Pick<Destination, "dataPageId" | "expectedAccountId">) => {
      return (
        storage.dataPageId === dataPageId &&
        storage.expectedAccountId === expectedAccountId
      );
    };
    const syncUploads = (view: EditorView) => {
      const attached = new Map<string, PictureUploadToken>();
      const allowed = canAdd(view);
      if (allowed) {
        view.state.doc.descendants((node) => {
          if (node.type.name !== "image") {
            return;
          }
          const token = node.attrs
            .pictureUploadToken as PictureUploadToken | null;
          const intent = token && intents.get(token);
          if (!token || !intent) {
            return;
          }
          if (!isOpeningPage(intent)) {
            intents.delete(token);
          } else if (
            intent.id === node.attrs.id &&
            node.attrs.picture === null
          ) {
            attached.set(intent.id, token);
          }
        });
      }
      for (const [id, { token, onStored }] of uploading) {
        if (attached.get(id) !== token) {
          uploading.delete(id);
          storage.uploads.discard(id, onStored);
        }
      }
      for (const [id, token] of attached) {
        if (uploading.has(id)) {
          continue;
        }
        const intent = intents.get(token)!;
        const { file, dataPageId, expectedAccountId } = intent;
        const onStored: UploadCompletion = ({ fileId, width, height }) => {
          if (uploading.get(id)?.onStored !== onStored) {
            return;
          }
          uploading.delete(id);
          intents.delete(token);
          if (
            editor.isDestroyed ||
            !canAdd(editor.view) ||
            !isOpeningPage(intent)
          ) {
            return;
          }
          const applied = updatePictureBlock(editor, {
            id,
            changes: { picture: { fileId }, width, height },
            isPartOfAdding: true,
            pictureUploadToken: token,
          });
          if (applied) {
            storage.pendingAdditions.delete(id);
          }
        };
        uploading.set(id, { token, onStored });
        storage.uploads.start({
          key: id,
          file,
          dataPageId,
          expectedAccountId,
          onStored,
        });
      }
    };
    const insertSupportedFiles = (
      files: File[],
      supported: boolean[],
      destination: Destination,
    ) => {
      const { dataPageId, expectedAccountId } = destination;
      if (
        editor.isDestroyed ||
        !canAdd(editor.view) ||
        !isOpeningPage(destination)
      ) {
        return;
      }
      if (supported.includes(false)) {
        notifyError(i18n._(msg`Use a PNG, JPEG or WebP picture`));
      }
      const valid = files.filter((_file, index) => {
        return supported[index];
      });
      if (!valid.length) {
        return;
      }
      const { view } = editor;
      const current = _rebaseInsertion(destination, view.state.doc);
      if (!current) {
        return;
      }
      if (
        current.kind === "spot" &&
        storage.uploads.get(current.spot.id)?.status === "working"
      ) {
        return;
      }
      const movedCaret =
        current.kind === "paste" &&
        !view.state.selection.eq(destination.selection);
      const insertion = _prepareInsertion(view, current);
      const { tr } = view.state;
      const bookmark = movedCaret ? tr.selection.getBookmark() : undefined;
      const added = _insertPictures(tr, insertion, valid);
      if (!added.length) {
        return;
      }
      if (bookmark) {
        tr.setSelection(bookmark.map(tr.mapping).resolve(tr.doc));
      }
      for (const { token, id, file } of added) {
        intents.set(token, { id, file, dataPageId, expectedAccountId });
      }
      view.dispatch(closeHistory(tr).scrollIntoView());
      destination.onInserted?.();
    };
    const addFiles = async (files: File[], destination: Destination) => {
      const release = storage.uploads.beginPreparation(files.length);
      try {
        const supported = await Promise.all(files.map(_hasSupportedType));
        insertSupportedFiles(files, supported, destination);
      } finally {
        release();
      }
    };
    const capture = (
      view: EditorView,
      insertion: Insertion,
      onInserted?: () => void,
    ): Destination | undefined => {
      const { dataPageId, expectedAccountId } = storage;
      const { doc, selection } = view.state;
      return dataPageId === undefined
        ? undefined
        : {
            dataPageId,
            expectedAccountId,
            doc,
            selection,
            insertion,
            onInserted,
          };
    };
    const pasteFiles = (
      view: EditorView,
      event: ClipboardEvent,
      onInsertedAtPageStart?: () => void,
    ): boolean => {
      const clipboard = event.clipboardData;
      const files = Array.from(clipboard?.files ?? []);
      if (
        !files.length ||
        _clipboardHasHtmlText(view.dom.ownerDocument, clipboard)
      ) {
        return false;
      }
      if (canAdd(view)) {
        const insertion: Insertion = onInsertedAtPageStart
          ? { kind: "paste", position: 0, range: undefined, beforeBlock: true }
          : _capturePaste(view.state);
        const destination = capture(view, insertion, onInsertedAtPageStart);
        if (destination) {
          void addFiles(files, destination);
        }
      }
      return true;
    };
    const listenForFileDrops = (
      view: EditorView,
      area: HTMLElement,
    ): (() => void) => {
      const listeners = new AbortController();
      const atEnd = area !== view.dom;
      const handles = (event: Event) => {
        return (
          !atEnd ||
          !(event.target instanceof Node) ||
          !view.dom.contains(event.target)
        );
      };
      // Catch native file drops before a gadget or another node view can
      // consume the event.
      const options = { capture: true, signal: listeners.signal };
      area.addEventListener(
        "dragover",
        (event) => {
          if (!handles(event) || !event.dataTransfer?.types.includes("Files")) {
            return;
          }
          event.preventDefault();
          const drop = canAdd(view)
            ? _findDrop(view, event, storage.uploads, atEnd)
            : null;
          event.dataTransfer.dropEffect = drop ? "copy" : "none";
          _setDrop(view, drop);
        },
        options,
      );
      area.addEventListener(
        "dragleave",
        (event) => {
          if (
            !(event.relatedTarget instanceof Node) ||
            !area.contains(event.relatedTarget)
          ) {
            _setDrop(view, null);
          }
        },
        options,
      );
      area.addEventListener(
        "dragend",
        () => {
          _setDrop(view, null);
        },
        options,
      );
      area.addEventListener(
        "drop",
        (event) => {
          const { dataTransfer } = event;
          if (!handles(event) || !dataTransfer?.types.includes("Files")) {
            return;
          }
          event.preventDefault();
          _setDrop(view, null);
          if (!canAdd(view)) {
            dataTransfer.dropEffect = "none";
            return;
          }
          // Focusing the editor can synchronously commit an inline picture
          // description.
          view.focus();
          const drop = canAdd(view)
            ? _findDrop(view, event, storage.uploads, atEnd)
            : null;
          const files = Array.from(dataTransfer.files);
          if (drop && files.length > 0) {
            const destination = capture(
              view,
              drop.kind === "spot"
                ? drop
                : { kind: "drop", target: drop.target, useBlankEnd: atEnd },
            );
            if (destination) {
              void addFiles(files, destination);
            }
          }
        },
        options,
      );
      return () => {
        listeners.abort();
      };
    };
    storage.listenForBodyFileDrops = (body) => {
      return listenForFileDrops(editor.view, body);
    };
    storage.pasteAtPageStart = (event, onInserted) => {
      return pasteFiles(editor.view, event, onInserted);
    };
    return [
      new Plugin<FileDrop | null>({
        key: dropKey,
        state: {
          init: () => {
            return null;
          },
          apply: (tr, current) => {
            const nextDrop = tr.getMeta(dropKey) as FileDrop | null | undefined;
            return nextDrop !== undefined
              ? nextDrop
              : tr.docChanged
                ? null
                : current;
          },
        },
        view: (editorView) => {
          const stopListening = listenForFileDrops(editorView, editorView.dom);
          const line = editorView.dom.ownerDocument.createElement("div");
          line.className = overlayCss.pageOverlaysLine ?? "";
          line.setAttribute("data-drop-line", "");
          line.setAttribute("aria-hidden", "true");
          return {
            destroy: () => {
              stopListening();
              line.remove();
            },
            update: (view, previous) => {
              _updateDropLine(view, line);
              if (view.state.doc !== previous.doc) {
                syncUploads(view);
              }
            },
          };
        },
        props: {
          decorations: _dropDecorations,
          handleDOMEvents: {
            paste: (view, event) => {
              if (
                !event.clipboardData?.files.length ||
                canAdd(view) ||
                _clipboardHasHtmlText(
                  view.dom.ownerDocument,
                  event.clipboardData,
                )
              ) {
                return false;
              }
              event.preventDefault();
              return true;
            },
          },
          handlePaste: (view, event) => {
            return pasteFiles(view, event);
          },
          transformCopied: (slice) => {
            return _changeSlice(slice, () => {
              return {
                copiedFrom: storage.dataPageId ?? null,
                isPictureLeftBehind: false,
                pictureUploadToken: null,
              };
            });
          },
          transformPasted: (slice) => {
            return _changeSlice(slice, ({ picture, copiedFrom }) => {
              return picture !== null &&
                "fileId" in picture &&
                copiedFrom !== (storage.dataPageId ?? null)
                ? {
                    copiedFrom: null,
                    picture: null,
                    isPictureLeftBehind: true,
                    pictureUploadToken: null,
                  }
                : {
                    copiedFrom: null,
                    isPictureLeftBehind: false,
                    pictureUploadToken: null,
                  };
            });
          },
        },
      }),
    ];
  },
  onDestroy() {
    this.storage.uploads.destroy();
  },
});
