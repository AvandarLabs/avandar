import { t } from "@lingui/core/macro";
import { Placeholder } from "@tiptap/extension-placeholder";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { createBlockSelectionKeys } from "@/views/DataPageView/editor/createBlockSelectionKeys";
import { createTitleKeys } from "@/views/DataPageView/editor/createTitleKeys";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { KeptSelection } from "@/views/DataPageView/editor/KeptSelection/KeptSelection";
import { createDataPageNodeViews } from "@/views/DataPageView/editor/nodeViews/createDataPageNodeViews";
import { createSlashMenuExtension } from "@/views/DataPageView/editor/SlashMenu/createSlashMenuExtension";
import type { DataPageNodeViewContext } from "@/views/DataPageView/editor/nodeViews/DataPageNodeViewContext";
import type { AnyExtension, Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/** What the keyboard needs from the rest of the page. */
export type DataPageExtensionsContext = DataPageNodeViewContext & {
  /** Moves focus into a gadget. False when nothing in it takes focus. */
  onEnterGadget: (blockId: string) => boolean;
  onEnterTitle: () => void;
};

/**
 * What a blank line says: its own hint always, otherwise how to go on, on the
 * line with the caret and on an empty page.
 */
function _getPlaceholder(options: {
  editor: Editor;
  node: ProseMirrorNode;
  hasAnchor: boolean;
  pos: number;
}): string {
  const { editor, node, hasAnchor, pos } = options;
  const { parent } = editor.state.doc.resolve(pos);
  const hint =
    parent.type.name === "listItem" && parent.firstChild === node
      ? parent.attrs.hint
      : node.attrs.hint;
  if (hint) {
    return hint;
  }
  const isShown = hasAnchor && (editor.isFocused || editor.isEmpty);
  if (!isShown) {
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

/**
 * Everything the data page editor is made of: what a page can hold, how it is
 * drawn, and what the keyboard does. `useDataPageEditor` installs it.
 */
export function createDataPageExtensions(
  context: Readonly<DataPageExtensionsContext>,
): AnyExtension[] {
  const { onEnterGadget, onEnterTitle } = context;
  return [
    ...createDataPageNodes(createDataPageNodeViews(context)),
    DataPageUpkeep,
    BlockGuards,
    KeptSelection,
    createBlockSelectionKeys({ onEnterGadget }),
    createTitleKeys({ onEnterTitle }),
    createSlashMenuExtension(),
    Placeholder.configure({
      includeChildren: true,
      showOnlyCurrent: false,
      placeholder: _getPlaceholder,
    }),
  ];
}
