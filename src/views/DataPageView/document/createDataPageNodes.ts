import { Extension, Node } from "@tiptap/core";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { SafeLink } from "@/components/RichText/SafeLink/SafeLink";
import {
  createDataPageNodeAttributes,
  createFieldCheck,
  PAGE_ID_ATTRIBUTE,
} from "@/views/DataPageView/document/createDataPageNodeAttributes";
import { DataPageBlockAdapters } from "@/views/DataPageView/document/DataPageBlockAdapters";
import { DataPageStarterKit } from "@/views/DataPageView/document/DataPageStarterKit";
import type { AnyDataPageBlockAdapter } from "@/views/DataPageView/document/DataPageBlockAdapter.types";
import type { AnyExtension, NodeViewRenderer } from "@tiptap/core";

const canStore = createFieldCheck({
  type: "paragraph",
  id: "paragraph",
  content: [],
});

/** The page. Its attributes are everything on it that is not a block. */
const DocumentNode = Node.create({
  name: "doc",
  topNode: true,
  content: "pageBlock+",
  // Editor document attributes are covered by undo.
  addAttributes: () => {
    const { header, style, filters, fieldLinks } = DataPageDocument.makeEmpty();
    return {
      header: { default: header },
      style: { default: style },
      filters: { default: filters },
      fieldLinks: { default: fieldLinks },
      pageType: { default: "blank" },
    };
  },
});

/**
 * A block this editor cannot change. It holds the block whole, so saving
 * writes it back as it was. Copying leaves it out: the ids inside it cannot be
 * changed, so a copy would share them.
 */
const LockedBlockNode = Node.create({
  name: "lockedBlock",
  group: "pageBlock cellBlock",
  atom: true,
  draggable: false,
  addAttributes: () => {
    return { block: { default: null, rendered: false } };
  },
  parseHTML: () => {
    return [];
  },
  renderHTML: () => {
    return ["div", { "data-page-locked": "" }];
  },
});

function _getNodeNames(
  isIncluded: (traits: AnyDataPageBlockAdapter["traits"]) => boolean = () => {
    return true;
  },
): string[] {
  return DataPageBlockAdapters.all.flatMap(({ traits, nodeNames }) => {
    return isIncluded(traits) ? nodeNames : [];
  });
}

const SPACE_ATTRIBUTES = createDataPageNodeAttributes({
  spaceAbove: { isValid: canStore("spaceAbove"), keepOnSplit: false },
});

const ALIGN_ATTRIBUTES = createDataPageNodeAttributes({
  align: { isValid: canStore("align") },
});

const WIDE_ATTRIBUTES = createDataPageNodeAttributes({
  wide: {
    isValid: (value) => {
      return value === true;
    },
  },
});

const HINT_ATTRIBUTES = createDataPageNodeAttributes({
  hint: { isValid: canStore("hint"), keepOnSplit: false },
});

/** The fields that blocks of several types share. */
const SharedBlockAttributes = Extension.create({
  name: "sharedBlockAttributes",
  addGlobalAttributes: () => {
    return [
      {
        types: _getNodeNames(),
        attributes: { id: PAGE_ID_ATTRIBUTE, ...SPACE_ATTRIBUTES },
      },
      {
        types: _getNodeNames(({ canAlign }) => {
          return canAlign === true;
        }),
        attributes: ALIGN_ATTRIBUTES,
      },
      {
        types: _getNodeNames(({ canBeWide }) => {
          return canBeWide === true;
        }),
        attributes: WIDE_ATTRIBUTES,
      },
      {
        types: ["paragraph", "heading", "quote", "listItem"],
        attributes: HINT_ATTRIBUTES,
      },
    ];
  },
});

/**
 * Everything a data page can contain, as editor nodes. Without arguments it
 * describes the page alone, which is enough to read, check, or change one. The
 * editor also passes `nodeViews`, keyed by node name, to draw blocks its own
 * way.
 */
export function createDataPageNodes(
  nodeViews: Readonly<Record<string, NodeViewRenderer>> = {},
): AnyExtension[] {
  const nodes = [
    LockedBlockNode,
    ...DataPageBlockAdapters.all.flatMap((adapter) => {
      return adapter.nodes;
    }),
  ];
  return [
    DocumentNode,
    DataPageStarterKit,
    SafeLink,
    ...nodes.map((node) => {
      const nodeView = nodeViews[node.name];
      return nodeView
        ? node.extend({
            addNodeView: () => {
              return nodeView;
            },
          })
        : node;
    }),
    SharedBlockAttributes,
  ];
}
