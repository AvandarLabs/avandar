import { mergeAttributes, Node } from "@tiptap/core";
import {
  createDataPageNodeAttributes,
  createFieldCheck,
} from "@/views/DataPageView/document/createDataPageNodeAttributes";
import { isGadgetReadable } from "@/views/DataPageView/gadgets/isGadgetReadable";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Json } from "$/types/database.types";
import type { DataPageBlockAdapter } from "@/views/DataPageView/document/DataPageBlockAdapter.types";

/** Fields only gadgets have that may be absent, where the editor holds null. */
const OPTIONAL_FIELDS = [
  "name",
  "hideName",
  "height",
  "pageFilters",
  "ownFilters",
  "onSelect",
] as const;

const canStore = createFieldCheck({
  type: "gadget",
  id: "gadget",
  kind: "gadget",
  settings: {},
});

/** A gadget: one block nobody types in, moved by its grip or border. */
const GadgetNode = Node.create({
  name: "gadget",
  group: "pageBlock cellBlock",
  atom: true,
  // The browser's own drag would also start from inside a map or a table.
  draggable: false,
  addAttributes: () => {
    return createDataPageNodeAttributes({
      kind: { defaultValue: "", isValid: canStore("kind") },
      settings: { defaultValue: null, isValid: canStore("settings") },
      ...Object.fromEntries(
        OPTIONAL_FIELDS.map((name) => {
          return [name, { isValid: canStore(name) }];
        }),
      ),
    });
  },
  parseHTML: () => {
    return [
      {
        tag: "div[data-page-gadget]",
        getAttrs: (element) => {
          try {
            const kind: unknown = JSON.parse(
              element.getAttribute("data-page-kind") ?? "null",
            );
            const settings: Json = JSON.parse(
              element.getAttribute("data-page-settings") ?? "null",
            );
            if (
              typeof kind !== "string" ||
              !canStore("kind")(kind) ||
              !canStore("settings")(settings)
            ) {
              return false;
            }
            return isGadgetReadable({
              type: "gadget",
              id: "gadget",
              kind,
              settings,
            })
              ? null
              : false;
          } catch {
            return false;
          }
        },
      },
    ];
  },
  renderHTML: ({ HTMLAttributes }) => {
    return ["div", mergeAttributes(HTMLAttributes, { "data-page-gadget": "" })];
  },
});

type GadgetAdapter = DataPageBlockAdapter<DataPageDocument.GadgetBlock>;

/** Gadgets between the page's form and the editor's: one attribute a field. */
export const GadgetBlockAdapter: GadgetAdapter = {
  blockType: "gadget",
  nodes: [GadgetNode],
  nodeNames: ["gadget"],
  traits: { canBeWide: true },
  toNode: (block) => {
    const { kind, settings } = block;
    return {
      type: "gadget",
      attrs: {
        kind,
        settings,
        ...Object.fromEntries(
          OPTIONAL_FIELDS.map((name) => {
            return [name, block[name] ?? null];
          }),
        ),
      },
    };
  },
  fromNode: ({ attrs = {} }) => {
    const presentFields = OPTIONAL_FIELDS.filter((name) => {
      return (attrs[name] ?? null) !== null;
    }).map((name) => {
      return [name, attrs[name]];
    });
    return {
      type: "gadget",
      kind: attrs.kind,
      settings: attrs.settings,
      ...Object.fromEntries(presentFields),
    };
  },
};
