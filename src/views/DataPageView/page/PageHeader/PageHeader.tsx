import { useLingui } from "@lingui/react/macro";
import { Selection, TextSelection } from "@tiptap/pm/state";
import { useRef, useState } from "react";
import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { OpeningLineInput } from "@/views/DataPageView/page/PageHeader/OpeningLineInput/OpeningLineInput";
import { PageByline } from "@/views/DataPageView/page/PageHeader/PageByline";
import { PageCover } from "@/views/DataPageView/page/PageHeader/PageCover/PageCover";
import css from "@/views/DataPageView/page/PageHeader/PageHeader.module.css";
import { PageLogo } from "@/views/DataPageView/page/PageHeader/PageLogo/PageLogo";
import { PageTitle } from "@/views/DataPageView/page/PageHeader/PageTitle/PageTitle";
import { AddHeaderPictures } from "@/views/DataPageView/pictures/AddHeaderPictures";
import type { Editor } from "@tiptap/core";
import type { ReactNode } from "react";

function useOpeningLine(options: { editor: Editor; isReadOnly: boolean }) {
  const { editor, isReadOnly } = options;
  const [isOpeningLine, setIsOpeningLine] = useState(false);
  const enterBody = () => {
    const start = Selection.atStart(editor.state.doc);
    if (isReadOnly || start instanceof TextSelection) {
      focusDataPage(editor, "start");
      return;
    }
    setIsOpeningLine(true);
  };
  const onSpaceClick = () => {
    if (isReadOnly) {
      return;
    }
    const first = editor.state.doc.firstChild;
    if (first?.type.name === "paragraph" && first.content.size === 0) {
      focusDataPage(editor, "start");
      return;
    }
    setIsOpeningLine(true);
  };
  const onClose = () => {
    setIsOpeningLine(false);
  };
  return { isOpeningLine, enterBody, onSpaceClick, onClose };
}

/** Everything over the first block of a page, in reading order. */
export function PageHeader(): ReactNode {
  const { editor, isReadOnly } = useDataPageEditorSession();
  const { t } = useLingui();
  const title = useRef<HTMLTextAreaElement>(null);
  const { isOpeningLine, enterBody, onSpaceClick, onClose } = useOpeningLine({
    editor,
    isReadOnly,
  });
  return (
    <header className={css.pageHeader}>
      <PageCover />
      <PageLogo />
      <AddHeaderPictures />
      <PageTitle input={title} onEnterBody={enterBody} />
      <PageByline />
      {!isReadOnly && !isOpeningLine ? (
        <button
          type="button"
          className={css.pageHeaderSpace}
          data-writable=""
          onClick={onSpaceClick}
        >
          <span
            className={css.pageHeaderSpaceHint}
          >{t`Write above the first block`}</span>
        </button>
      ) : (
        <div aria-hidden className={css.pageHeaderSpace} />
      )}
      {!isReadOnly && isOpeningLine ? (
        <OpeningLineInput editor={editor} titleRef={title} onClose={onClose} />
      ) : null}
    </header>
  );
}
