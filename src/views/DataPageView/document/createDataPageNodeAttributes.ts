import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Json } from "$/types/database.types";
import type { Attribute } from "@tiptap/core";

/** What links and comments find a block by, in the editor and the reader. */
const ID_HTML_NAME = "data-tile-id";

/** The id of a block, a column or a canvas item. Upkeep fills it in. */
export const PAGE_ID_ATTRIBUTE: Attribute = {
  default: null,
  // A block split in two keeps its id on one half only.
  keepOnSplit: false,
  parseHTML: (element) => {
    return element.getAttribute(ID_HTML_NAME) || null;
  },
  renderHTML: ({ id }) => {
    return id === null ? {} : { [ID_HTML_NAME]: id };
  },
};

type NodeAttribute = {
  /** What the editor holds when the field is absent. Usually null. */
  defaultValue?: unknown;

  /** Checks a value read back from pasted HTML, which anyone could write. */
  isValid: (value: unknown) => boolean;

  /** False when only the first half of a split block keeps the value. */
  keepOnSplit?: boolean;
};

function _parseJson(json: string | null): unknown {
  try {
    return JSON.parse(json ?? "");
  } catch {
    return undefined;
  }
}

/**
 * Checks for the fields of one block type, made from the page format's own
 * rules: a value is valid when `block` could be stored with it. `block` is any
 * storable block of that type.
 */
export function createFieldCheck(
  block: Readonly<DataPageDocument.Block>,
): (name: string) => (value: unknown) => boolean {
  return (name) => {
    return (value) => {
      const result = DataPageDocument.fromJson({
        ...(DataPageDocument.toJson(DataPageDocument.makeEmpty()) as object),
        blocks: [{ ...block, [name]: value as Json }],
      });
      return (
        result.status === "ready" &&
        result.document.blocks[0]?.type === block.type
      );
    };
  };
}

/**
 * Declares the attributes of a page node so that they survive the trip through
 * HTML when the node is copied and pasted. For example, a gadget uses it for
 * its settings. A pasted value that fails its check becomes the default.
 */
export function createDataPageNodeAttributes(
  attributes: Readonly<Record<string, NodeAttribute>>,
): Record<string, Partial<Attribute>> {
  return Object.fromEntries(
    Object.entries(attributes).map(
      ([name, { defaultValue = null, isValid, keepOnSplit = true }]) => {
        const htmlName = `data-page-${name.toLowerCase()}`;
        return [
          name,
          {
            default: defaultValue,
            keepOnSplit,
            parseHTML: (element: HTMLElement) => {
              const value = _parseJson(element.getAttribute(htmlName));
              return value !== undefined && isValid(value)
                ? value
                : defaultValue;
            },
            renderHTML: (nodeAttributes: Record<string, unknown>) => {
              const value = nodeAttributes[name];
              return value === defaultValue
                ? {}
                : { [htmlName]: JSON.stringify(value) };
            },
          },
        ];
      },
    ),
  );
}
