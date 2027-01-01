import { history } from "@tiptap/pm/history";
import { EditorState } from "@tiptap/pm/state";
import { vi } from "vitest";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import { SampleGadgetView } from "@/views/DataPageView/gadgets/SampleGadget/SampleGadgetView";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { AnyGadgetView } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { LayoutPart } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/** A gadget's kind and its stored height. Null is the usual height. */
export type GadgetSize = { kind: string; height: number | null };

/** Pages with gadgets of different heights, for tests of rows. */
export const SizedGadgets = {
  /** Usually 420 pixels tall. */
  MAP: { kind: "map", height: null },

  /** Usually 320 pixels tall. */
  CHART: { kind: "chart", height: null },

  /** Usually 120 pixels tall, and never grows by itself. */
  NUMBER: { kind: "number", height: null },

  /** Of a kind that the editor does not know. */
  UNKNOWN: { kind: "mystery", height: null },

  /** Makes the kinds above known until all mocks are restored. */
  mockKinds: (): void => {
    const views: Record<string, AnyGadgetView> = {
      map: { ...SampleGadgetView, defaultHeight: 420 },
      chart: { ...SampleGadgetView, defaultHeight: 320 },
      number: { ...SampleGadgetView, defaultHeight: 120, keepsHeight: true },
    };
    vi.spyOn(GadgetViews, "get").mockImplementation((kind) => {
      return views[kind];
    });
  },

  /** Opens a page where the gadgets with these ids have these sizes. */
  open: (options: {
    page: readonly LayoutPart[];
    sizes: Readonly<Record<string, GadgetSize>>;
  }): EditorState => {
    const { page, sizes } = options;
    const { tr } = EditorState.create({ doc: LayoutPages.make(page) });
    Object.entries(sizes).forEach(([id, { kind, height }]) => {
      const position = LayoutPages.find(tr.doc, id);
      tr.setNodeAttribute(position, "kind", kind);
      tr.setNodeAttribute(position, "height", height);
    });
    return EditorState.create({ doc: tr.doc, plugins: [history()] });
  },

  /** The stored height of every gadget on a page, by its id. */
  getHeights: (doc: ProseMirrorNode): Record<string, number | null> => {
    const heights: Record<string, number | null> = {};
    doc.descendants((node) => {
      if (node.type.name === "gadget") {
        heights[node.attrs.id] = node.attrs.height;
      }
    });
    return heights;
  },
} satisfies Record<string, GadgetSize | ((...args: never[]) => unknown)>;
