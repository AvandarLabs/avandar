import { t } from "@lingui/core/macro";
import { Extension, isNodeEmpty } from "@tiptap/core";
import { DOMSerializer } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { CanvasPaste } from "@/views/DataPageView/editor/CanvasPaste/CanvasPaste";
import { createArrangeKeys } from "@/views/DataPageView/editor/createArrangeKeys/createArrangeKeys";
import { createBlockSelectionKeys } from "@/views/DataPageView/editor/createBlockSelectionKeys";
import { createCanvasKeys } from "@/views/DataPageView/editor/createCanvasKeys/createCanvasKeys";
import { createTitleKeys } from "@/views/DataPageView/editor/createTitleKeys";
import { DataPageEditability } from "@/views/DataPageView/editor/DataPageEditability";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { KeptSelection } from "@/views/DataPageView/editor/KeptSelection";
import { LayoutStyles } from "@/views/DataPageView/editor/LayoutStyles/LayoutStyles";
import { createDataPageNodeViews } from "@/views/DataPageView/editor/nodeViews/createDataPageNodeViews";
import { createNumberPlacesPlugin } from "@/views/DataPageView/editor/numberPlaces/createNumberPlacesPlugin/createNumberPlacesPlugin";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { createSlashMenuExtension } from "@/views/DataPageView/editor/SlashMenu/createSlashMenuExtension";
import { PictureFilesExtension } from "@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension";
import { PictureKeys } from "@/views/DataPageView/pictures/PictureKeys/PictureKeys";
import type { DataPageNodeViewContext } from "@/views/DataPageView/editor/nodeViews/DataPageNodeViewContext.types";
import type { PictureFilesOptions } from "@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension";
import type { AnyExtension } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorView, NodeViewConstructor } from "@tiptap/pm/view";

/** What the keyboard needs from the rest of the page. */
export type DataPageExtensionsContext = DataPageNodeViewContext & {
  /** Moves focus into a gadget. False when nothing in it takes focus. */
  onEnterGadget: (blockId: string) => boolean;
  onEnterTitle: () => void;
  pictureFiles?: PictureFilesOptions;
};

/**
 * What a blank line says: its own hint always, otherwise how to go on, on the
 * line with the caret and on an empty page.
 */
function _getPlaceholder(options: {
  node: ProseMirrorNode;
  parent: ProseMirrorNode | null;
  showPrompt: boolean;
}): string {
  const { node, parent, showPrompt } = options;
  const hint =
    parent?.type.name === "listItem" && parent.firstChild === node
      ? parent.attrs.hint
      : node.attrs.hint;
  if (hint) {
    return hint;
  }
  if (!showPrompt) {
    return "";
  }
  switch (node.type.name) {
    case "paragraph":
      return t`Write, or press / to add something`;
    case "heading":
      return t`Heading`;
    case "quote":
      return t`Quote`;
    default:
      return "";
  }
}

function _createTextBlockWalker(options: {
  view: EditorView;
  textBlocks: WeakSet<Node>;
}): TreeWalker {
  const { view, textBlocks } = options;
  // Match text blocks in document order with one walk of the rendered DOM.
  // Opaque node views and widgets cannot contain editable page text blocks.
  return view.dom.ownerDocument.createTreeWalker(
    view.dom,
    NodeFilter.SHOW_ELEMENT,
    {
      acceptNode(node) {
        if (textBlocks.has(node)) {
          return NodeFilter.FILTER_ACCEPT;
        }
        return (node as Element).getAttribute("contenteditable") === "false"
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_SKIP;
      },
    },
  );
}

function _updatePlaceholders(options: {
  view: EditorView;
  textBlocks: WeakSet<Node>;
  isEditable: boolean;
  isFocused: boolean;
}): void {
  const { view, textBlocks, isEditable, isFocused } = options;
  const { doc, selection } = view.state;
  const { anchor } = selection;
  const isEmptyDoc = isEditable && isNodeEmpty(doc);
  const walker = _createTextBlockWalker({ view, textBlocks });
  doc.descendants((node, pos, parent) => {
    if (!node.isTextblock) {
      return !node.isAtom;
    }
    const dom = walker.nextNode() as HTMLElement | null;
    if (!dom) {
      return false;
    }
    const isEmpty = isEditable && node.content.size === 0;
    dom.classList.toggle("is-empty", isEmpty);
    dom.classList.toggle("is-editor-empty", isEmpty && isEmptyDoc);
    if (isEmpty) {
      const hasAnchor = anchor >= pos && anchor <= pos + node.nodeSize;
      const placeholder = _getPlaceholder({
        node,
        parent,
        showPrompt: hasAnchor && (isFocused || isEmptyDoc),
      });
      if (dom.getAttribute("data-placeholder") !== placeholder) {
        dom.setAttribute("data-placeholder", placeholder);
      }
    } else {
      dom.removeAttribute("data-placeholder");
    }
    return false;
  });
}

function _createTextBlockNodeView(
  textBlocks: WeakSet<Node>,
): NodeViewConstructor {
  return (node, view) => {
    // Use the schema's normal DOM and let ProseMirror manage its content.
    const { dom, contentDOM } = DOMSerializer.renderSpec(
      view.dom.ownerDocument,
      node.type.spec.toDOM!(node),
    );
    textBlocks.add(dom);
    return {
      dom,
      contentDOM,
      ignoreMutation: (mutation) => {
        return (
          mutation.type === "attributes" &&
          mutation.target === dom &&
          (mutation.attributeName === "class" ||
            mutation.attributeName === "data-placeholder")
        );
      },
    };
  };
}

/** Draws the blank-line prompts for `createDataPageExtensions`. */
const DataPagePlaceholder = Extension.create({
  name: "dataPagePlaceholder",
  addProseMirrorPlugins() {
    const { editor } = this;
    const textBlocks = new WeakSet<Node>();
    const renderTextBlock = _createTextBlockNodeView(textBlocks);
    const nodeViews = Object.fromEntries(
      Object.values(editor.schema.nodes)
        .filter((type) => {
          return type.isTextblock;
        })
        .map((type) => {
          return [type.name, renderTextBlock];
        }),
    );
    const update = (view: EditorView) => {
      _updatePlaceholders({
        view,
        textBlocks,
        isEditable: editor.isEditable,
        isFocused: editor.isFocused,
      });
    };
    return [
      new Plugin({
        props: { nodeViews },
        view: (view) => {
          update(view);
          return { update };
        },
      }),
    ];
  },
});

/**
 * Refuses every change to a page that cannot be edited, and takes back the add
 * line that was open when it stopped being editable.
 */
const DataPageReadOnly = Extension.create({
  name: "dataPageReadOnly",
  addProseMirrorPlugins() {
    const { editor } = this;
    let wasEditable = editor.isEditable;
    return [
      new Plugin({
        filterTransaction: (tr) => {
          return (
            !tr.docChanged ||
            editor.isEditable ||
            AddLine.isTemporaryTransaction(tr)
          );
        },
        view: () => {
          return {
            update: (view) => {
              const isClosing = wasEditable && !editor.isEditable;
              wasEditable = editor.isEditable;
              if (!isClosing) {
                return;
              }
              // A view cannot take a change while it is being updated.
              queueMicrotask(() => {
                if (view.isDestroyed) {
                  return;
                }
                AddLine.cancel(view);
                // Any change of state lets an open menu see it must close.
                view.dispatch(view.state.tr);
              });
            },
          };
        },
      }),
    ];
  },
});

/**
 * Everything the data page editor is made of: what a page can hold, how it is
 * drawn, and what the keyboard does. `useDataPageEditor` installs it.
 */
export function createDataPageExtensions(
  context: Readonly<DataPageExtensionsContext>,
): AnyExtension[] {
  const { interactions, onEnterGadget, onEnterTitle } = context;
  return [
    ...createDataPageNodes(createDataPageNodeViews(context)),
    DataPageReadOnly,
    DataPageEditability.extension,
    PictureFilesExtension.configure(context.pictureFiles),
    PictureKeys,
    DataPageUpkeep,
    BlockGuards,
    CanvasPaste,
    KeptSelection,
    LayoutStyles.extension,
    Extension.create({
      name: "numberPlaces",
      addProseMirrorPlugins: () => {
        return [createNumberPlacesPlugin()];
      },
    }),
    createArrangeKeys(interactions),
    createCanvasKeys({ interactions, onEnterGadget }),
    createBlockSelectionKeys({ onEnterGadget }),
    createTitleKeys({ onEnterTitle }),
    createSlashMenuExtension(),
    DataPagePlaceholder,
  ];
}
