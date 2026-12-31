import { useLingui } from "@lingui/react/macro";
import { closeHistory } from "@tiptap/pm/history";
import { insertDataPageBlock } from "@/views/DataPageView/editor/insertDataPageBlock";
import { InsertItems } from "@/views/DataPageView/editor/InsertItems/InsertItems";
import { AddBlockButtons } from "@/views/DataPageView/editor/nodeViews/AddBlockButtons";
import type { EditorView } from "@tiptap/pm/view";
import type { ReactNode } from "react";

type Props = {
  view: EditorView;

  /** Where the column with the open spot starts. */
  getColumnPosition: () => number | undefined;
};

/** The buttons that fill a column nobody has put anything in. */
export function OpenSpotButtons({ view, getColumnPosition }: Props): ReactNode {
  const { t } = useLingui();
  return (
    <AddBlockButtons
      label={t`Fill this spot`}
      items={InsertItems.forSpots}
      onAdd={({ makeBlock }) => {
        const columnPosition = getColumnPosition();
        if (columnPosition !== undefined) {
          const { tr } = view.state;
          insertDataPageBlock(tr, {
            block: makeBlock(),
            position: columnPosition + 1,
          });
          view.dispatch(closeHistory(tr));
          view.focus();
        }
      }}
    />
  );
}
