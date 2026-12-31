import { mergeAttributes, Node } from "@tiptap/core";
import { createDataPageNodeAttributes, createFieldCheck } from "@/views/DataPageView/document/createDataPageNodeAttributes";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageBlockAdapter } from "@/views/DataPageView/document/DataPageBlockAdapter.types";

const canStore = createFieldCheck({ type: "image", id: "image", picture: null, alt: "" });

/** Maps stored picture fields to their editor attributes. */
export const PICTURE_ATTRIBUTES = { picture: "picture", alt: "alt", caption: "caption", width: "pictureWidth", height: "pictureHeight" } as const;

/** Identifies an unfinished file gesture while its node remains in editor history. */
export type PictureUploadToken = Readonly<{ id: string }>;

const ImageNode = Node.create({
  name: "image",
  group: "pageBlock cellBlock",
  atom: true,
  draggable: false,
  addAttributes: () => ({
    ...createDataPageNodeAttributes({
      picture: { isValid: canStore("picture") },
      alt: { defaultValue: "", isValid: canStore("alt") },
      caption: { isValid: canStore("caption") },
      pictureWidth: { isValid: canStore("width") },
      pictureHeight: { isValid: canStore("height") },
      copiedFrom: { isValid: (value) => typeof value === "string" },
    }),
    isPictureLeftBehind: { default: false, rendered: false },
    pictureUploadToken: { default: null, rendered: false, parseHTML: () => null },
  }),
  parseHTML: () => [{ tag: "figure[data-page-image]" }],
  renderHTML: ({ HTMLAttributes }) => ["figure", mergeAttributes(HTMLAttributes, { "data-page-image": "" })],
});

/** Converts picture blocks between stored pages and the editor. */
export const ImageBlockAdapter: DataPageBlockAdapter<DataPageDocument.ImageBlock> = {
  blockType: "image",
  nodes: [ImageNode],
  nodeNames: ["image"],
  traits: { canBeWide: true },
  toNode: (block) => ({
    type: "image",
    attrs: Object.fromEntries(Object.entries(PICTURE_ATTRIBUTES).map(([field, attribute]) => [attribute, block[field as keyof typeof PICTURE_ATTRIBUTES] ?? null])),
  }),
  fromNode: ({ attrs = {} }) => ({
    type: "image",
    picture: attrs.picture,
    alt: attrs.alt,
    ...Object.fromEntries(Object.entries(PICTURE_ATTRIBUTES).filter(([field, attribute]) => field !== "picture" && field !== "alt" && attrs[attribute] != null).map(([field, attribute]) => [field, attrs[attribute]])),
  }),
};
