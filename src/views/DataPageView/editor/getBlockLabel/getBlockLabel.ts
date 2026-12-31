import { makeMap } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { IconColumns2, IconLock } from "@tabler/icons-react";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { InsertItems } from "@/views/DataPageView/editor/InsertItems/InsertItems";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import { getSampleGadgetLabel } from "@/views/DataPageView/gadgets/SampleGadget/getSampleGadgetLabel";
import { BlockFit } from "@/views/DataPageView/layout/BlockMoves/BlockFit";
import type { InsertItem } from "@/views/DataPageView/editor/InsertItems/InsertItem.types";
import type { Icon } from "@tabler/icons-react";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/** What people know a block by. */
export type BlockLabel = { icon: Icon; text: string };

/** More than fits. A long text would be laid out again on every move. */
const MAX_TEXT_LENGTH = 80;

/** What tells the add menu's items apart in the editor. */
function _getKey(node: {
  type: string;
  level?: unknown;
  surface?: unknown;
}): string {
  return `${node.type} ${node.level ?? ""} ${node.surface ?? ""}`;
}

const ITEMS: ReadonlyMap<string, InsertItem> = makeMap(InsertItems.all, {
  keyFn: (item) => {
    const block = item.makeBlock();
    const { type, attrs } = DataPageEditorAdapter.toEditorBlock(block, "page");
    return _getKey({
      type: String(type),
      level: attrs?.level,
      surface: attrs?.surface,
    });
  },
});

function _getItem(node: ProseMirrorNode): InsertItem | undefined {
  const type = BlockFit.isBox(node) ? "container" : node.type.name;
  const plainText = _getKey({ type: "paragraph" });
  const defaultBox = _getKey({ type: "container", surface: "info" });
  return (
    ITEMS.get(
      _getKey({ type, level: node.attrs.level, surface: node.attrs.surface }),
    ) ??
    (BlockFit.isBox(node)
      ? ITEMS.get(defaultBox)
      : node.isTextblock
        ? ITEMS.get(plainText)
        : undefined)
  );
}

function _getFirstWords(node: ProseMirrorNode): string {
  return node
    .textBetween(0, node.content.size, " ", " ")
    .replaceAll(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TEXT_LENGTH);
}

/**
 * The icon of a block and a few words that say which one it is: the name of a
 * gadget, the title of a box, or the first words of a text. Without any, it is
 * what the add menu calls such a block.
 */
export function getBlockLabel(node: ProseMirrorNode): BlockLabel {
  const { type, attrs } = node;
  if (type.name === "row") {
    return { icon: IconColumns2, text: t`Row` };
  }
  const kind =
    type.name === "gadget" ? GadgetViews.get(attrs.kind) : _getItem(node);
  const sampleLabel =
    type.name === "gadget" && attrs.kind === "sample"
      ? getSampleGadgetLabel(attrs.settings)
      : undefined;
  const text = attrs.name || sampleLabel || attrs.title || _getFirstWords(node);
  return kind
    ? { icon: kind.icon, text: text || i18n._(kind.label) }
    : { icon: IconLock, text: text || t`Part that can't be changed` };
}
