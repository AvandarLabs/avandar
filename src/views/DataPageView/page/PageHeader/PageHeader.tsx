import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { PageByline } from "@/views/DataPageView/page/PageHeader/PageByline";
import { PageCover } from "@/views/DataPageView/page/PageHeader/PageCover";
import css from "@/views/DataPageView/page/PageHeader/PageHeader.module.css";
import { PageLogo } from "@/views/DataPageView/page/PageHeader/PageLogo";
import { PageTitle } from "@/views/DataPageView/page/PageHeader/PageTitle/PageTitle";
import type { Editor } from "@tiptap/core";
import type { ReactNode } from "react";

/** Puts the caret at the start, adding a line if the first block has no text line. */
function _writeAtStart(editor: Editor): void {
  const { view } = editor;
  AddLine.close({ view });
  const { doc, schema, tr } = view.state;
  if (!doc.firstChild?.isTextblock) {
    view.dispatch(tr.insert(0, schema.nodes.paragraph!.create()));
  }
  focusDataPage(editor, "start");
}

/** Everything over the first block of a page, in reading order. */
export function PageHeader(): ReactNode {
  const { editor, isReadOnly } = useDataPageEditorSession();
  return (
    <header className={css.pageHeader}>
      <PageCover />
      <PageLogo />
      <PageTitle />
      <PageByline />
      <div
        aria-hidden
        className={css.pageHeaderSpace}
        data-writable={isReadOnly ? undefined : ""}
        onMouseDown={(event) => {
          if (!isReadOnly && event.button === 0) {
            event.preventDefault();
            _writeAtStart(editor);
          }
        }}
      />
    </header>
  );
}
