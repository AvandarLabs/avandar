import { useLingui } from "@lingui/react/macro";
import { Selection, TextSelection } from "@tiptap/pm/state";
import { useRef, useState } from "react";
import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import {
  useDataPageAttribute,
  useDataPageEditorSession,
} from "@/views/DataPageView/page/DataPageEditorSession";
import { OpeningLineInput } from "@/views/DataPageView/page/PageHeader/OpeningLineInput/OpeningLineInput";
import { PageByline } from "@/views/DataPageView/page/PageHeader/PageByline/PageByline";
import { PageCover } from "@/views/DataPageView/page/PageHeader/PageCover";
import css from "@/views/DataPageView/page/PageHeader/PageHeader.module.css";
import { PageLogo } from "@/views/DataPageView/page/PageHeader/PageLogo";
import { PageTitle } from "@/views/DataPageView/page/PageHeader/PageTitle/PageTitle";
import type { Editor } from "@tiptap/core";
import type { ReactNode, RefObject } from "react";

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

function _focusBylineOrEnter({
  header,
  enterBody,
}: {
  header: RefObject<HTMLElement | null>;
  enterBody: () => void;
}): void {
  const firstField = header.current?.querySelector<HTMLTextAreaElement>(
    "[data-page-byline-field]",
  );
  if (firstField) {
    firstField.focus();
  } else {
    enterBody();
  }
}

/** Everything over the first block of a page, in reading order. */
export function PageHeader(): ReactNode {
  const { editor, isReadOnly } = useDataPageEditorSession();
  const { t } = useLingui();
  const { hideTitle } = useDataPageAttribute("header");
  const title = useRef<HTMLTextAreaElement>(null);
  const header = useRef<HTMLElement>(null);
  const { isOpeningLine, enterBody, onSpaceClick, onClose } = useOpeningLine({
    editor,
    isReadOnly,
  });
  return (
    <header ref={header} className={css.pageHeader} data-page-header="">
      <PageCover />
      <PageLogo />
      {!hideTitle ? (
        <PageTitle
          input={title}
          onEnterBody={() => {
            _focusBylineOrEnter({ header, enterBody });
          }}
        />
      ) : null}
      <PageByline onEnterBody={enterBody} />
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
