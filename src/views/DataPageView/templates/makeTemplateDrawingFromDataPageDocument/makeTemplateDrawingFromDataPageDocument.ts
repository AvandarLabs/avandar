import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

/** One shape representing a text, data or picture block in a preview. */
export type DrawingShape = {
  tone: "words" | "data" | "picture";
  x: number;
  y: number;
  width: number;
  height: number;
};
const GAP = 4;
const MARGINS = { narrow: 34, standard: 20, full: 8 } as const;
const SCALE = 9;
type Area = { x: number; width: number; y: number };

type DrawingSpan = Pick<Area, "x" | "width">;
type BlockDrawing = { shapes: DrawingShape[]; end: number };

function _drawBlocks(options: {
  blocks: readonly DataPageDocument.Block[];
  area: Area;
  wideArea?: DrawingSpan;
}): BlockDrawing {
  const { blocks, area, wideArea } = options;
  return blocks.reduce<{ shapes: DrawingShape[]; end: number }>(
    (drawn, block) => {
      const span =
        (block.type === "gadget" || block.type === "image") && block.wide
          ? (wideArea ?? area)
          : area;
      const { shapes, end } = _drawBlock({
        block,
        area: { ...span, y: drawn.end },
      });
      return { shapes: [...drawn.shapes, ...shapes], end: end + GAP };
    },
    { shapes: [], end: area.y },
  );
}

function _drawRow({
  block,
  area,
}: {
  block: DataPageDocument.RowBlock;
  area: Area;
}): BlockDrawing {
  const available = area.width - GAP * (block.columns.length - 1);
  let x = area.x;
  const columns = block.columns.map((column) => {
    const width = (available * column.width) / 1200;
    const drawn = _drawBlocks({
      blocks: column.blocks,
      area: { x, width, y: area.y },
    });
    x += width + GAP;
    return drawn;
  });
  return {
    shapes: columns.flatMap(({ shapes }) => {
      return shapes;
    }),
    end:
      Math.max(
        area.y,
        ...columns.map(({ end }) => {
          return end;
        }),
      ) - GAP,
  };
}
function _drawBlock({
  block,
  area,
}: {
  block: DataPageDocument.Block;
  area: Area;
}): BlockDrawing {
  if (block.type === "row") {
    return _drawRow({ block, area });
  }
  const shape = ({
    tone,
    width,
    height,
    y = area.y,
  }: {
    tone: DrawingShape["tone"];
    width: number;
    height: number;
    y?: number;
  }): DrawingShape => {
    return { tone, x: area.x, y, width, height };
  };
  if (block.type === "gadget") {
    const height =
      (block.height ?? GadgetViews.get(block.kind)?.defaultHeight ?? 200) /
      SCALE;
    return {
      shapes: [shape({ tone: "data", width: area.width, height })],
      end: area.y + height,
    };
  }
  if (block.type === "image") {
    return {
      shapes: [shape({ tone: "picture", width: area.width, height: 20 })],
      end: area.y + 20,
    };
  }
  return _drawTextBlock({ type: block.type, area });
}

function _drawTextBlock({
  type,
  area,
}: {
  type: DataPageDocument.Block["type"];
  area: Area;
}): BlockDrawing {
  const widths =
    type === "heading" ? [0.45] : type === "list" ? [0.6, 0.6, 0.6] : [1, 0.7];
  const height = type === "heading" ? 3 : 2;
  const shapes = widths.map((width, index): DrawingShape => {
    return {
      x: area.x,
      tone: "words",
      width: area.width * width,
      height,
      y: area.y + index * (height + 2),
    };
  });
  return {
    shapes,
    end: area.y + widths.length * height + (widths.length - 1) * 2,
  };
}

/** Draws a preview from the page blocks for the template chooser. */
export function makeTemplateDrawingFromDataPageDocument(
  document: DataPageDocument.T,
): DrawingShape[] {
  const margin = MARGINS[document.style.width];
  const area = { x: margin, width: 150 - margin * 2, y: 8 };
  const wideMargin =
    document.style.width === "narrow" ? MARGINS.standard : margin;
  const wideArea = { x: wideMargin, width: 150 - wideMargin * 2 };
  const shapes: DrawingShape[] = [];
  const add = ({
    tone,
    width,
    height,
    x = area.x,
  }: {
    tone: DrawingShape["tone"];
    width: number;
    height: number;
    x?: number;
  }) => {
    shapes.push({ tone, x, y: area.y, width, height });
    area.y += height + GAP;
  };
  if (document.header.cover) {
    add({ tone: "picture", width: wideArea.width, height: 16, x: wideArea.x });
  }
  if (document.header.logo) {
    add({ tone: "picture", width: 14, height: 8 });
  }
  add({ tone: "words", width: area.width * 0.55, height: 4 });
  shapes.push(
    ..._drawBlocks({ blocks: document.blocks, area, wideArea }).shapes,
  );
  return shapes
    .filter(({ y }) => {
      return y < 96;
    })
    .map((shape) => {
      return {
        ...shape,
        height: Math.min(shape.height, 96 - shape.y),
      };
    });
}
