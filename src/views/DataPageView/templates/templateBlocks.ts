import { uuid } from "$/lib/uuid";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";

/** Constructs blocks for page templates, including their fresh identifiers. */
export const templateBlocks = {
  spot: (hint: string): DataPageDocument.TextBlock => {
    return { type: "paragraph", id: uuid(), content: [], hint };
  },
  heading: (text: string): DataPageDocument.TextBlock => {
    return { type: "heading", id: uuid(), level: 2, content: [{ type: "text", text }] };
  },
  headingSpot: (hint: string, level: 2 | 3 = 2): DataPageDocument.TextBlock => {
    return { type: "heading", id: uuid(), level, content: [], hint };
  },
  picture: (): DataPageDocument.ImageBlock => {
    return { type: "image", id: uuid(), picture: null, alt: "" };
  },
  gadget: (kind: "chart" | "map" | "number", options: { height?: number; wide?: true } = {}): DataPageDocument.GadgetBlock => {
    const settings = GadgetViews.get(kind)?.defaultSettings;
    if (settings === undefined) {
      throw new Error(`There is no gadget called ${kind}`);
    }
    return { type: "gadget", id: uuid(), kind, settings: structuredClone(settings), ...options };
  },
  /** `parts` are twelfths of the width: [8, 4] is two thirds and one third. */
  row: (columns: ReadonlyArray<{ parts: number; blocks: DataPageDocument.CellBlock[] }>): DataPageDocument.RowBlock => {
    return {
      type: "row", id: uuid(),
      columns: columns.map(({ parts, blocks }) => {
        return { id: uuid(), width: (DataPageDocument.WIDTH_UNITS / 12) * parts, blocks };
      }),
    };
  },
};
