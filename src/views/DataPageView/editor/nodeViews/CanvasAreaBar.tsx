import { useLingui } from "@lingui/react/macro";
import { closeHistory } from "@tiptap/pm/history";
import { TextSelection } from "@tiptap/pm/state";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { InsertItems } from "@/views/DataPageView/editor/InsertItems/InsertItems";
import { AddBlockButtons } from "@/views/DataPageView/editor/nodeViews/AddBlockButtons";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type { InsertItem } from "@/views/DataPageView/editor/InsertItems/InsertItem.types";
import type { EditorView } from "@tiptap/pm/view";
import type { ReactNode } from "react";

type Props = {
  view: EditorView;

  /** Where the canvas area starts. */
  getAreaPosition: () => number | undefined;
};

/** Adds something where there is room, ready to be written in or set up. */
function _addToArea(options: {
  view: EditorView;
  areaPosition: number;
  item: InsertItem;
}): void {
  const { view, areaPosition, item } = options;
  const { tr, schema } = view.state;
  const node = schema.nodeFromJSON(
    DataPageEditorAdapter.toEditorBlock(item.makeBlock(), "cell"),
  );
  const position = CanvasItems.add(tr, { areaPosition, node });
  if (node.isTextblock) {
    tr.setSelection(TextSelection.create(tr.doc, position + 2));
  }
  view.dispatch(closeHistory(tr));
  if (node.isTextblock) {
    view.focus();
    return;
  }
  selectDataPageBlock(view, position);
}

/** The buttons that add text or a gadget to a canvas area. */
export function CanvasAreaBar({ view, getAreaPosition }: Props): ReactNode {
  const { t } = useLingui();
  return (
    <AddBlockButtons
      label={t`Add to this area`}
      items={InsertItems.forSpots}
      onAdd={(item) => {
        const areaPosition = getAreaPosition();
        if (areaPosition !== undefined) {
          _addToArea({ view, areaPosition, item });
        }
      }}
    />
  );
}
