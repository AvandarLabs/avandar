import { NodeSelection } from "@tiptap/pm/state";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import { BlockFit } from "@/views/DataPageView/layout/BlockMoves/BlockFit";
import { PageRows } from "@/views/DataPageView/layout/PageRows/PageRows";
import type { CanvasItemBox } from "@/views/DataPageView/layout/CanvasGeometry/CanvasGeometry";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

const { WIDTH_UNITS } = DataPageDocument;

/** From one place to try for something new to the next, across and down. */
const SEARCH_STEP = { x: 72, y: 40 };
const MARGIN = 24;
const NEW_ITEM = { width: 480, height: 120 };

/** How far apart things land when no place is free. */
const CASCADE = { x: 48, y: 28 };
const CASCADE_LENGTH = 6;

/**
 * How far a copy lies from what it was copied from: further along, or back
 * when it is against the end or the bottom. The small steps are for an item
 * that has almost no room around it.
 */
const COPY_OFFSETS = [24, -24, 1, -1];

type ItemSize = Pick<CanvasItemBox, "width" | "height">;

/** An item of a canvas area, and the area around it. */
type CanvasPlace = {
  item: ProseMirrorNode;
  area: ProseMirrorNode;
  areaPosition: number;
  index: number;
};

function _isItem(node: ProseMirrorNode): boolean {
  return node.type.name === "canvasItem";
}

function _getBox({ attrs }: ProseMirrorNode): CanvasItemBox {
  const { x, y, width, height } = attrs;
  return { x, y, width, height };
}

function _doOverlap([first, second]: readonly [
  CanvasItemBox,
  CanvasItemBox,
]): boolean {
  return (
    first.x < second.x + second.width &&
    first.x + first.width > second.x &&
    first.y < second.y + second.height &&
    first.y + first.height > second.y
  );
}

/** A box pulled back into its area. One that is too large is cut to fit. */
function _fitInArea(options: {
  area: ProseMirrorNode;
  box: CanvasItemBox;
}): CanvasItemBox {
  const { area, box } = options;
  const width = Math.min(box.width, WIDTH_UNITS);
  const height = Math.min(box.height, area.attrs.height);
  return {
    x: Math.max(0, Math.min(box.x, WIDTH_UNITS - width)),
    y: Math.max(0, Math.min(box.y, area.attrs.height - height)),
    width,
    height,
  };
}

function _getPlace({
  doc,
  position,
}: Readonly<{ doc: ProseMirrorNode; position: number }>):
  | CanvasPlace
  | undefined {
  const $position = doc.resolve(position);
  const item = $position.nodeAfter;
  return item && _isItem(item)
    ? {
        item,
        area: $position.parent,
        areaPosition: $position.before(),
        index: $position.index(),
      }
    : undefined;
}

/** How large a block is when it comes to a canvas area. */
function _getNewSize(node: ProseMirrorNode): ItemSize {
  const usualHeight =
    node.type.name === "image"
      ? 320
      : GadgetViews.get(node.attrs.kind)?.defaultHeight;
  return {
    width: NEW_ITEM.width,
    height: node.attrs.height ?? usualHeight ?? NEW_ITEM.height,
  };
}

function _getSteps(options: { end: number; step: number }): number[] {
  const { end, step } = options;
  const count = Math.max(0, Math.floor((end - MARGIN) / step) + 1);
  return Array.from({ length: count }, (_, index) => {
    return MARGIN + index * step;
  });
}

/** The places the search tries for a box of one size, along each side. */
function _getSearchSteps({
  area,
  size,
}: Readonly<{ area: ProseMirrorNode; size: ItemSize }>): {
  xs: number[];
  ys: number[];
} {
  return {
    xs: _getSteps({ end: WIDTH_UNITS - size.width, step: SEARCH_STEP.x }),
    ys: _getSteps({
      end: area.attrs.height - size.height,
      step: SEARCH_STEP.y,
    }),
  };
}

/** The first of the places, row by row, where a box covers nothing. */
function _findClearBox(
  options: Readonly<{
    area: ProseMirrorNode;
    size: ItemSize;
    xs: readonly number[];
    ys: readonly number[];
  }>,
): CanvasItemBox | undefined {
  const { area, size, xs, ys } = options;
  return ys
    .flatMap((y) => {
      return xs.map((x) => {
        return { x, y, ...size };
      });
    })
    .find((box) => {
      return (
        box.x + box.width <= WIDTH_UNITS &&
        box.y + box.height <= area.attrs.height &&
        !area.children.some((item) => {
          return _doOverlap([box, _getBox(item)]);
        })
      );
    });
}

/**
 * Finds where something new covers nothing. When the area is full, each new
 * item lands a little further along, so none hides the one before it.
 */
function _findFreeBox(options: {
  area: ProseMirrorNode;
  size: ItemSize;
}): CanvasItemBox {
  const { area, size } = options;
  const steps = _getSearchSteps({ area, size });
  const freeBox = _findClearBox({ area, size, ...steps });
  if (freeBox) {
    return freeBox;
  }
  // Look again at the size the area can hold, this time also against the
  // area's own edges and where each item ends.
  const { width, height } = _fitInArea({ area, box: { x: 0, y: 0, ...size } });
  const cut = { width, height };
  const cutSteps = _getSearchSteps({ area, size: cut });
  const boxes = area.children.map(_getBox);
  const edgeBox = _findClearBox({
    area,
    size: cut,
    xs: [
      ...cutSteps.xs,
      0,
      ...boxes.map((box) => {
        return box.x + box.width;
      }),
    ],
    ys: [
      ...cutSteps.ys,
      0,
      ...boxes.map((box) => {
        return box.y + box.height;
      }),
    ],
  });
  const step = area.childCount % CASCADE_LENGTH;
  const box = {
    x: MARGIN + step * CASCADE.x,
    y: MARGIN + step * CASCADE.y,
    ...size,
  };
  return edgeBox ?? _fitInArea({ area, box });
}

/** Where an item starts once it is number `index` of its area. */
function _getItemPosition(options: {
  tr: Transaction;
  areaPosition: number;
  index: number;
}): number {
  const { tr, areaPosition, index } = options;
  return tr.doc
    .nodeAt(areaPosition)!
    .children.slice(0, index)
    .reduce((position, item) => {
      return position + item.nodeSize;
    }, areaPosition + 1);
}

/**
 * Copies an item at the first diagonal offset with an unused origin.
 * If all candidates share an origin with an item, uses the first candidate.
 */
function _makeCopy({
  item,
  area,
}: Readonly<Pick<CanvasPlace, "item" | "area">>): ProseMirrorNode {
  const { x, y, ...size } = _getBox(item);
  const boxes = COPY_OFFSETS.flatMap((step) => {
    return Array.from({ length: area.childCount + 1 }, (_, index) => {
      const offset = step * (index + 1);
      return _fitInArea({
        area,
        box: { x: x + offset, y: y + offset, ...size },
      });
    });
  });
  const freeBox = boxes.find((box) => {
    return !area.children.some(({ attrs }) => {
      return attrs.x === box.x && attrs.y === box.y;
    });
  });
  const attrs = { ...item.attrs, ...(freeBox ?? boxes[0]) };
  return item.type.create(attrs, item.content);
}

/** What an item holds, for the page. A gadget keeps the height it had. */
function _getBlocks(item: ProseMirrorNode): ProseMirrorNode[] {
  return item.children.map((node) => {
    return node.type.name === "gadget" && item.childCount === 1
      ? node.type.create({ ...node.attrs, height: item.attrs.height })
      : node;
  });
}

/** The nearest item in front of or behind another that touches it. */
function _findRestackIndex(
  options: CanvasPlace & { side: "front" | "back" },
): number {
  const { item, area, index, side } = options;
  const isTouching = (other: ProseMirrorNode, otherIndex: number) => {
    const isOnSide = side === "front" ? otherIndex > index : otherIndex < index;
    return isOnSide && _doOverlap([_getBox(item), _getBox(other)]);
  };
  return side === "front"
    ? area.children.findIndex(isTouching)
    : area.children.findLastIndex(isTouching);
}

/**
 * What can be done with the items of a canvas area besides moving them around
 * in it, as edits to one transaction. Later items lie on top of earlier ones.
 * Functions that return a boolean say whether anything changed.
 */
export const CanvasItems = {
  /** Whether a node is something placed on a canvas area. */
  isItem: _isItem,

  /** The item that starts at a position and its area, if there is one. */
  getPlace: _getPlace,

  /** Where an item lies, as it is stored. */
  getBox: _getBox,

  /** A box pulled back into its area. */
  fitInArea: _fitInArea,

  /** A box where something new covers nothing, if there is room. */
  findFreeBox: _findFreeBox,

  /** How large a block is when it comes to a canvas area. */
  getNewSize: _getNewSize,

  /**
   * Puts a block on a canvas area, on top of what is there, and returns where
   * its item starts. Without a box it goes where it covers nothing.
   */
  add: (
    options: Readonly<{
      tr: Transaction;
      areaPosition: number;
      node: ProseMirrorNode;
      box?: CanvasItemBox;
    }>,
  ): number => {
    const { tr, areaPosition, node } = options;
    const area = tr.doc.nodeAt(areaPosition)!;
    const size = _getNewSize(node);
    let box = options.box ?? _findFreeBox({ area, size });
    if (
      !options.box &&
      node.type.name === "image" &&
      (box.width !== size.width ||
        box.height !== size.height ||
        area.children.some((item) => _doOverlap([box, _getBox(item)])))
    ) {
      const bottom = Math.max(0, ...area.children.map((item) => {
        return item.attrs.y + item.attrs.height;
      }));
      box = { x: MARGIN, y: bottom + MARGIN, ...size };
      const height = Math.max(area.attrs.height, box.y + box.height + MARGIN);
      tr.setNodeMarkup(areaPosition, undefined, { ...area.attrs, height });
    }
    const position = areaPosition + area.nodeSize - 1;
    const { canvasItem } = tr.doc.type.schema.nodes;
    tr.insert(position, canvasItem!.create(box, node));
    return position;
  },

  /**
   * Makes the item around a gadget as large as the gadget needs, when it is
   * all the item holds. The item was made for a line of text.
   */
  makeRoomFor: ({
    tr,
    position,
  }: Readonly<{ tr: Transaction; position: number }>): void => {
    const $position = tr.doc.resolve(position);
    const { parent: item, nodeAfter: node } = $position;
    if (!_isItem(item) || !node?.isAtom || item.childCount > 1) {
      return;
    }
    const { x, y, ...size } = _getBox(item);
    const usual = _getNewSize(node);
    const box = _fitInArea({
      area: $position.node(-1),
      box: {
        x,
        y,
        width: Math.max(size.width, usual.width),
        height: Math.max(size.height, usual.height),
      },
    });
    tr.setNodeMarkup($position.before(), undefined, { ...item.attrs, ...box });
  },

  /**
   * Copies an item on its own area. Tries offset origins before placing it
   * at an origin already used by another item.
   */
  makeCopy: _makeCopy,

  /** What an item holds, for the page. A gadget keeps the height it had. */
  getBlocks: _getBlocks,

  /**
   * Moves an item in front of the next one that it touches, or behind it, so
   * that every step can be seen.
   */
  restack: ({
    tr,
    position,
    side,
  }: Readonly<{
    tr: Transaction;
    position: number;
    side: "front" | "back";
  }>): boolean => {
    const place = _getPlace({ doc: tr.doc, position });
    const index = place ? _findRestackIndex({ ...place, side }) : -1;
    if (!place || index === -1) {
      return false;
    }
    const { item, areaPosition } = place;
    tr.delete(position, position + item.nodeSize);
    const target = _getItemPosition({ tr, areaPosition, index });
    tr.insert(target, item);
    tr.setSelection(NodeSelection.create(tr.doc, target));
    return true;
  },

  /** Takes an item off its area. What it held goes below the area. */
  takeOut: ({
    tr,
    position,
  }: Readonly<{ tr: Transaction; position: number }>): boolean => {
    const place = _getPlace({ doc: tr.doc, position });
    if (!place || !BlockFit.canLeaveCell(place.item)) {
      return false;
    }
    const { item, area, areaPosition } = place;
    const below = areaPosition + area.nodeSize;
    tr.insert(below, _getBlocks(item));
    tr.delete(position, position + item.nodeSize);
    // A box that left the item becomes one that can hold rows. That replaces
    // it, so it happens before it is selected.
    const firstRepair = tr.mapping.maps.length;
    PageRows.normalize(tr);
    const landed = tr.mapping.slice(firstRepair).map(below - item.nodeSize);
    tr.setSelection(NodeSelection.create(tr.doc, landed));
    return true;
  },
};
