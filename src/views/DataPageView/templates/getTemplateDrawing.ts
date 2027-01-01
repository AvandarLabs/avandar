import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

export type DrawingShape = { tone: "words" | "data" | "picture"; x: number; y: number; width: number; height: number };
const GAP = 4;
const MARGINS = { narrow: 34, standard: 20, full: 8 } as const;
const SCALE = 9;
type Area = { x: number; width: number; y: number };

function _drawBlocks(
  blocks: readonly DataPageDocument.Block[],
  area: Area,
  wideArea?: Pick<Area, "x" | "width">,
): { shapes: DrawingShape[]; end: number } {
  return blocks.reduce<{ shapes: DrawingShape[]; end: number }>((drawn, block) => {
    const span = (block.type === "gadget" || block.type === "image") && block.wide ? wideArea ?? area : area;
    const { shapes, end } = _drawBlock(block, { ...span, y: drawn.end });
    return { shapes: [...drawn.shapes, ...shapes], end: end + GAP };
  }, { shapes: [], end: area.y });
}

function _drawBlock(block: DataPageDocument.Block, area: Area): { shapes: DrawingShape[]; end: number } {
  if (block.type === "row") {
    const available = area.width - GAP * (block.columns.length - 1);
    let x = area.x;
    const columns = block.columns.map((column) => {
      const width = available * column.width / 1200;
      const drawn = _drawBlocks(column.blocks, { x, width, y: area.y });
      x += width + GAP;
      return drawn;
    });
    return { shapes: columns.flatMap(({ shapes }) => shapes), end: Math.max(area.y, ...columns.map(({ end }) => end)) - GAP };
  }
  const shape = (tone: DrawingShape["tone"], width: number, height: number, y = area.y): DrawingShape => ({ tone, x: area.x, y, width, height });
  if (block.type === "gadget") {
    const height = (block.height ?? GadgetViews.get(block.kind)?.defaultHeight ?? 200) / SCALE;
    return { shapes: [shape("data", area.width, height)], end: area.y + height };
  }
  if (block.type === "image") return { shapes: [shape("picture", area.width, 20)], end: area.y + 20 };
  const widths = block.type === "heading" ? [0.45] : block.type === "list" ? [0.6, 0.6, 0.6] : [1, 0.7];
  const height = block.type === "heading" ? 3 : 2;
  const shapes = widths.map((width, index) => shape("words", area.width * width, height, area.y + index * (height + 2)));
  return { shapes, end: area.y + widths.length * height + (widths.length - 1) * 2 };
}

/** Draws a compact preview from the actual page blocks for the template chooser. */
export function getTemplateDrawing(document: DataPageDocument.T): DrawingShape[] {
  const margin = MARGINS[document.style.width];
  const area = { x: margin, width: 150 - margin * 2, y: 8 };
  const wideMargin = document.style.width === "narrow" ? MARGINS.standard : margin;
  const wideArea = { x: wideMargin, width: 150 - wideMargin * 2 };
  const shapes: DrawingShape[] = [];
  const add = (tone: DrawingShape["tone"], width: number, height: number, x = area.x) => {
    shapes.push({ tone, x, y: area.y, width, height });
    area.y += height + GAP;
  };
  if (document.header.cover) add("picture", wideArea.width, 16, wideArea.x);
  if (document.header.logo) add("picture", 14, 8);
  add("words", area.width * 0.55, 4);
  shapes.push(..._drawBlocks(document.blocks, area, wideArea).shapes);
  return shapes.filter(({ y }) => y < 96).map((shape) => ({ ...shape, height: Math.min(shape.height, 96 - shape.y) }));
}
