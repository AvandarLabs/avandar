import { mergeAttributes, wrappingInputRule } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import { liftListItemsOneLevel } from "@/views/DataPageView/editor/leaveLists/leaveLists";
import { canSinkListItemWithinDepth } from "@/views/DataPageView/editor/limitListDepth/limitListDepth";
import type { AnyExtension, Node } from "@tiptap/core";

/** Where every text block may go: on the page, in a column, in a box. */
const TEXT_BLOCK_GROUPS = "pageBlock cellBlock";
const LIST_GROUPS = `${TEXT_BLOCK_GROUPS} list`;

/** How a numbered list starts when someone types `3. `. One is the usual. */
const NUMBERED_LINE_PATTERN = /^(\d{1,9})\.\s$/;

const HEADING_LEVELS = [1, 2, 3, 4] as const;

/**
 * Headings drawn one tag lower than their level, because the page's title is
 * the only first-level heading. Headings from elsewhere keep their level.
 */
function _limitHeading(heading: Node): Node {
  return heading.extend({
    group: TEXT_BLOCK_GROUPS,
    parseHTML: () => {
      return HEADING_LEVELS.flatMap((level) => {
        return [
          // Before the plain tags, which would read our own h2 as level 2.
          { tag: `[data-heading="${level}"]`, attrs: { level }, priority: 60 },
          { tag: `h${level}`, attrs: { level } },
        ];
      });
    },
    renderHTML: ({ node, HTMLAttributes }) => {
      const level: number = node.attrs.level;
      const attributes = mergeAttributes(HTMLAttributes, {
        "data-heading": level,
      });
      return [`h${level + 1}`, attributes, 0];
    },
  });
}

/** Numbered lists whose first number is null when it is the usual one. */
function _limitOrderedList(orderedList: Node): Node {
  return orderedList.extend({
    group: LIST_GROUPS,
    addAttributes: () => {
      return {
        start: {
          default: null,
          parseHTML: (element: HTMLElement) => {
            const start = Number(element.getAttribute("start") ?? 1);
            return Number.isSafeInteger(start) && start !== 1 ? start : null;
          },
        },
      };
    },
    addInputRules() {
      return [
        wrappingInputRule({
          find: NUMBERED_LINE_PATTERN,
          type: this.type,
          getAttributes: ([, start]) => {
            return { start: start === "1" ? null : Number(start) };
          },
          joinPredicate: ([, start], node) => {
            return node.childCount + (node.attrs.start ?? 1) === Number(start);
          },
        }),
      ];
    },
  });
}

function _limitToPageFormat(extension: AnyExtension): AnyExtension {
  switch (extension.name) {
    case "heading":
      return _limitHeading(extension as Node);
    case "paragraph":
    case "codeBlock":
    case "horizontalRule":
      return extension.extend({ group: TEXT_BLOCK_GROUPS });
    case "bulletList":
      return extension.extend({ group: LIST_GROUPS });
    case "orderedList":
      return _limitOrderedList(extension as Node);
    case "listItem":
      return (extension as Node).extend({
        content: "paragraph (bulletList | orderedList)*",
        addKeyboardShortcuts() {
          return {
            ...this.parent?.(),
            Tab: () => {
              return (
                !canSinkListItemWithinDepth(this.editor.state) ||
                this.editor.commands.sinkListItem(this.name)
              );
            },
            "Shift-Tab": () => {
              return (
                this.editor.commands.liftListItem(this.name) ||
                this.editor.commands.command(({ tr }) => {
                  return liftListItemsOneLevel(tr);
                })
              );
            },
          };
        },
      });
    case "code":
      // The page format can hold code that is also bold or a link.
      return extension.extend({ excludes: "" });
    default:
      return extension;
  }
}

/** The app's shared text blocks, limited to what the page format can store. */
export const DataPageStarterKit = StarterKit.extend({
  addExtensions() {
    const extensions: AnyExtension[] = this.parent?.() ?? [];
    return extensions.map(_limitToPageFormat);
  },
}).configure({
  document: false,
  blockquote: false,
  dropcursor: false,
  heading: { levels: [...HEADING_LEVELS] },
  link: false,
  trailingNode: false,
});
