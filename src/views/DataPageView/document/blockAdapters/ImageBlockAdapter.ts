import { mergeAttributes, Node } from "@tiptap/core";
import {
  createDataPageNodeAttributes,
  createFieldCheck,
} from "@/views/DataPageView/document/createDataPageNodeAttributes";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageBlockAdapter } from "@/views/DataPageView/document/DataPageBlockAdapter.types";

const canStore = createFieldCheck({
  type: "image",
  id: "image",
  picture: null,
  alt: "",
});

/** Maps stored picture fields to their editor attributes. */
export const PICTURE_ATTRIBUTES = {
  /** Stores the file reference or external address. */
  picture: "picture",
  /** Stores the accessible description. */
  alt: "alt",
  /** Stores the text displayed below the picture. */
  caption: "caption",
  /** Stores intrinsic width independently of layout dimensions. */
  width: "pictureWidth",
  /** Stores intrinsic height independently of layout dimensions. */
  height: "pictureHeight",
} as const;

/**
 * Identifies an unfinished file gesture while its node remains in editor
 * history.
 */
export type PictureUploadToken = Readonly<{ id: string }>;

const ImageNode = Node.create({
  name: "image",
  group: "pageBlock cellBlock",
  atom: true,
  draggable: false,
  addAttributes: () => {
    return {
      ...createDataPageNodeAttributes({
        picture: { isValid: canStore("picture") },
        alt: { defaultValue: "", isValid: canStore("alt") },
        caption: { isValid: canStore("caption") },
        pictureWidth: { isValid: canStore("width") },
        pictureHeight: { isValid: canStore("height") },
        copiedFrom: {
          isValid: (value) => {
            return typeof value === "string";
          },
        },
      }),
      isPictureLeftBehind: { default: false, rendered: false },
      pictureUploadToken: {
        default: null,
        rendered: false,
        parseHTML: () => {
          return null;
        },
      },
    };
  },
  parseHTML: () => {
    return [{ tag: "figure[data-page-image]" }];
  },
  renderHTML: ({ HTMLAttributes }) => {
    return [
      "figure",
      mergeAttributes(HTMLAttributes, { "data-page-image": "" }),
    ];
  },
});

type ImageBlock = DataPageDocument.ImageBlock;

/** Converts picture blocks between stored pages and the editor. */
export const ImageBlockAdapter: DataPageBlockAdapter<ImageBlock> = {
  blockType: "image",
  nodes: [ImageNode],
  nodeNames: ["image"],
  traits: { canBeWide: true },
  toNode: (block) => {
    return {
      type: "image",
      attrs: Object.fromEntries(
        Object.entries(PICTURE_ATTRIBUTES).map(([field, attribute]) => {
          return [
            attribute,
            block[field as keyof typeof PICTURE_ATTRIBUTES] ?? null,
          ];
        }),
      ),
    };
  },
  fromNode: ({ attrs = {} }) => {
    return {
      type: "image",
      picture: attrs.picture,
      alt: attrs.alt,
      ...Object.fromEntries(
        Object.entries(PICTURE_ATTRIBUTES)
          .filter(([field, attribute]) => {
            return (
              field !== "picture" && field !== "alt" && attrs[attribute] != null
            );
          })
          .map(([field, attribute]) => {
            return [field, attrs[attribute]];
          }),
      ),
    };
  },
};
