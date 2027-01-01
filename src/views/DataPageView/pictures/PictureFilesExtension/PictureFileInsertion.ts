import { NodeSelection } from "@tiptap/pm/state";
import { uuid } from "$/lib/uuid";
import { getDataPageBlockPosition } from "@/views/DataPageView/editor/getDataPageBlockPosition";
import { insertDataPageBlock } from "@/views/DataPageView/editor/insertDataPageBlock";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { placeBlock } from "@/views/DataPageView/layout/BlockMoves/placeBlock";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import { PictureFileDrop } from "./PictureFileDrop";
import type { PictureDropSpot } from "./PictureFileDrop";
import type { PictureUploadToken } from "@/views/DataPageView/document/blockAdapters/ImageBlockAdapter/ImageBlockAdapter";
import type { BlockDropTarget } from "@/views/DataPageView/layout/PageGeometry.types";
import type { Range } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState, Selection, Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/** A paste or drop destination captured before file inspection. */
export type PictureInsertion =
  | {
      kind: "paste";
      position: number;
      range: Range | undefined;
      beforeBlock?: true;
    }
  | { kind: "spot"; spot: PictureDropSpot }
  | { kind: "drop"; target: BlockDropTarget; useBlankEnd?: boolean };

type PictureAddition = { id: string; file: File; token: PictureUploadToken };

function _capturePaste(state: EditorState): PictureInsertion {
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
function _findUnchangedBlock({
  doc,
  original,
}: {
  doc: ProseMirrorNode;
  original: ProseMirrorNode;
}): number | undefined {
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

function _rebaseDrop({
  doc,
  original,
  target,
}: {
  doc: ProseMirrorNode;
  original: ProseMirrorNode;
  target: BlockDropTarget;
}): BlockDropTarget | undefined {
  const position =
    target.type === "besideColumn" ? target.rowPosition : target.position;
  const { nodeAfter, nodeBefore } = original.resolve(position);
  const anchor = nodeAfter ?? (target.type === "insert" ? nodeBefore : null);
  if (!anchor) {
    return undefined;
  }
  const mapped = _findUnchangedBlock({ doc, original: anchor });
  if (mapped === undefined) {
    return undefined;
  }
  return target.type === "besideColumn"
    ? { ...target, rowPosition: mapped }
    : { ...target, position: mapped + (nodeAfter ? 0 : anchor.nodeSize) };
}

function _rebase({
  doc,
  original,
  insertion,
}: {
  doc: ProseMirrorNode;
  original: ProseMirrorNode;
  insertion: PictureInsertion;
}): PictureInsertion | undefined {
  if (doc === original) {
    return insertion;
  }
  if (insertion.kind === "drop") {
    const target = _rebaseDrop({ doc, original, target: insertion.target });
    return target && { ...insertion, target };
  }
  const position =
    insertion.kind === "spot" ? insertion.spot.position : insertion.position;
  const anchor = original.nodeAt(position);
  if (!anchor) {
    return undefined;
  }
  const mapped = _findUnchangedBlock({ doc, original: anchor });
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

/** Takes the temporary add line out of a valid gesture without its query. */
function _prepareInsertion({
  view,
  insertion,
}: {
  view: EditorView;
  insertion: PictureInsertion;
}): PictureInsertion {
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

function _getStartingPosition({
  doc,
  insertion,
}: {
  doc: ProseMirrorNode;
  insertion: PictureInsertion;
}): number | undefined {
  const last = doc.lastChild;
  if (
    insertion.kind === "drop" &&
    insertion.useBlankEnd &&
    insertion.target.type === "insert" &&
    insertion.target.position === doc.content.size &&
    last?.type.name === "paragraph" &&
    last.content.size === 0
  ) {
    return doc.content.size - last.nodeSize;
  }
  return insertion.kind === "paste" && !insertion.beforeBlock
    ? insertion.position
    : undefined;
}

function _claimSpot({
  tr,
  spot,
  file,
}: {
  tr: Transaction;
  spot: PictureDropSpot;
  file: File;
}): PictureAddition | undefined {
  const { id, position } = spot;
  const node = tr.doc.nodeAt(position);
  if (!node || node.attrs.picture !== null) {
    return undefined;
  }
  const token = { id: uuid() };
  // History keeps the original spot while storage fills its successor.
  tr.replaceWith(
    position,
    position + node.nodeSize,
    node.type.create(
      { ...node.attrs, pictureUploadToken: token },
      null,
      node.marks,
    ),
  );
  tr.setSelection(NodeSelection.create(tr.doc, position));
  return { id, file, token };
}

function _placePicture({
  tr,
  target,
  addition,
}: {
  tr: Transaction;
  target: BlockDropTarget;
  addition: PictureAddition;
}): number {
  const { id, token } = addition;
  const node = tr.doc.type.schema.nodes.image!.create({
    id,
    pictureUploadToken: token,
  });
  const position = placeBlock(tr, { target, node });
  tr.setSelection(NodeSelection.create(tr.doc, position));
  return position;
}

/** Places a picture in its own canvas item for a file drop. */
function _placeOnCanvas({
  tr,
  areaPosition,
  addition,
}: {
  tr: Transaction;
  areaPosition: number;
  addition: PictureAddition;
}): void {
  const { id, token } = addition;
  const node = tr.doc.type.schema.nodes.image!.create({
    id,
    pictureUploadToken: token,
  });
  const position = CanvasItems.add({ tr, areaPosition, node });
  tr.setSelection(NodeSelection.create(tr.doc, position));
}

function _insertAfter({
  tr,
  position,
  addition,
}: {
  tr: Transaction;
  position: number;
  addition: PictureAddition;
}): number | undefined {
  const { id, token } = addition;
  const inserted = insertDataPageBlock(tr, {
    block: { type: "image", id, picture: null, alt: "" },
    position,
  });
  if (inserted !== undefined) {
    setBlockAttributes(tr, {
      position: inserted,
      attributes: { pictureUploadToken: token },
    });
  }
  return inserted;
}

function _getInsertionTarget(
  insertion: PictureInsertion,
): BlockDropTarget | undefined {
  return insertion.kind === "drop"
    ? insertion.target
    : insertion.kind === "paste" && insertion.beforeBlock
      ? { type: "insert", position: insertion.position }
      : undefined;
}

function _insertCanvasPictures({
  tr,
  files,
  target,
}: {
  tr: Transaction;
  files: readonly File[];
  target: Extract<BlockDropTarget, { type: "canvas" }>;
}): PictureAddition[] {
  const added: PictureAddition[] = [];
  files.some((file) => {
    const id = uuid();
    const addition = { id, file, token: { id } };
    if (!PictureFileDrop.canPlacePicture({ doc: tr.doc, target })) {
      return true;
    }
    _placeOnCanvas({ tr, areaPosition: target.position, addition });
    added.push(addition);
    return false;
  });
  return added;
}

function _insertPictures({
  tr,
  insertion,
  files,
}: {
  tr: Transaction;
  insertion: PictureInsertion;
  files: readonly File[];
}): PictureAddition[] {
  const added: PictureAddition[] = [];
  let position = _getStartingPosition({ doc: tr.doc, insertion });
  const target = _getInsertionTarget(insertion);
  if (target?.type === "canvas") {
    return _insertCanvasPictures({ tr, target, files });
  }
  files.some((file) => {
    if (!added.length && insertion.kind === "spot") {
      const addition = _claimSpot({ tr, spot: insertion.spot, file });
      if (!addition) {
        return true;
      }
      position = insertion.spot.position;
      added.push(addition);
      return false;
    }
    const id = uuid();
    const addition = { id, file, token: { id } };
    if (target && position === undefined) {
      if (!PictureFileDrop.canPlacePicture({ doc: tr.doc, target })) {
        return true;
      }
      position = _placePicture({ tr, target, addition });
    } else if (position !== undefined) {
      position = _insertAfter({ tr, position, addition });
    }
    if (position !== undefined) {
      added.push(addition);
    }
    return false;
  });
  return added;
}

function _createTransaction({
  view,
  current,
  files,
  openingSelection,
}: {
  view: EditorView;
  current: PictureInsertion;
  files: readonly File[];
  openingSelection: Selection;
}): { tr: Transaction; added: PictureAddition[] } | undefined {
  const movedCaret =
    current.kind === "paste" && !view.state.selection.eq(openingSelection);
  const insertion = _prepareInsertion({ view, insertion: current });
  const { tr } = view.state;
  const bookmark = movedCaret ? tr.selection.getBookmark() : undefined;
  const added = _insertPictures({ tr, insertion, files });
  if (!added.length) {
    return undefined;
  }
  if (bookmark) {
    tr.setSelection(bookmark.map(tr.mapping).resolve(tr.doc));
  }
  return { tr, added };
}

/**
 * Captures the paste target for PictureFilesExtension and gives
 * createPictureFileUploads a transaction that groups all files for undo.
 */
export const PictureFileInsertion = {
  /** Records the block and paragraph range at the start of a native paste. */
  capturePaste: _capturePaste,

  /** Keeps an asynchronous file gesture anchored to the block it started on. */
  rebase: _rebase,

  /** Prepares the add line and groups supported files in one transaction. */
  createTransaction: _createTransaction,
};
