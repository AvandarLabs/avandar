import { useLingui } from "@lingui/react/macro";
import { Textarea } from "@mantine/core";
import { closeHistory } from "@tiptap/pm/history";
import { Selection, TextSelection } from "@tiptap/pm/state";
import { useRef, useState } from "react";
import { pasteAtPageStart } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { PageByline } from "@/views/DataPageView/page/PageHeader/PageByline";
import { PageCover } from "@/views/DataPageView/page/PageHeader/PageCover";
import css from "@/views/DataPageView/page/PageHeader/PageHeader.module.css";
import { PageLogo } from "@/views/DataPageView/page/PageHeader/PageLogo";
import { PageTitle } from "@/views/DataPageView/page/PageHeader/PageTitle/PageTitle";
import type { Editor } from "@tiptap/core";
import type { ReactNode } from "react";

/** Inserts the opening text and its paragraphs in one edit. */
function _insertOpeningText(editor: Editor, text: string): void {
  const { view } = editor;
  const { schema, tr } = view.state;
  const paragraphs = text.split(/\r\n?|\n/).map((line) => {
    return schema.nodes.paragraph!.create(null, line ? schema.text(line) : null);
  });
  const end = paragraphs.reduce((size, node) => size + node.nodeSize, 0);
  tr.insert(0, paragraphs);
  tr.setSelection(TextSelection.create(tr.doc, end - 1));
  view.dispatch(closeHistory(tr).scrollIntoView());
  focusDataPage(editor);
}

/** Everything over the first block of a page, in reading order. */
export function PageHeader(): ReactNode {
  const { t } = useLingui();
  const { editor, isReadOnly } = useDataPageEditorSession();
  const title = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const [isOpeningLine, setIsOpeningLine] = useState(false);
  const enterBody = () => {
    if (
      isReadOnly ||
      Selection.atStart(editor.state.doc) instanceof TextSelection
    ) {
      focusDataPage(editor, "start");
      return;
    }
    setIsOpeningLine(true);
  };
  const closeOpening = () => {
    composing.current = false;
    setIsOpeningLine(false);
  };
  const writeOpening = (text: string) => {
    if (text) {
      closeOpening();
      _insertOpeningText(editor, text);
    }
  };
  return (
    <header className={css.pageHeader}>
      <PageCover />
      <PageLogo />
      <PageTitle input={title} onEnterBody={enterBody} />
      <PageByline />
      <div
        aria-hidden
        className={css.pageHeaderSpace}
        data-writable={isReadOnly ? undefined : ""}
        onClick={() => {
          if (isReadOnly) {
            return;
          }
          const first = editor.state.doc.firstChild;
          if (first?.type.name === "paragraph" && first.content.size === 0) {
            focusDataPage(editor, "start");
          } else {
            setIsOpeningLine(true);
          }
        }}
      />
      {!isReadOnly && isOpeningLine ? (
        <Textarea
          autoFocus
          rows={1}
          variant="unstyled"
          classNames={{ input: css.pageOpeningInput }}
          aria-label={t`Opening line`}
          placeholder={t`Write, or press / to add something`}
          onBlur={closeOpening}
          onPaste={(event) => {
            event.preventDefault();
            if (pasteAtPageStart(editor.view, event.nativeEvent)) {
              closeOpening();
              focusDataPage(editor);
            }
          }}
          onChange={(event) => {
            if (!composing.current) {
              writeOpening(event.currentTarget.value);
            }
          }}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={(event) => {
            composing.current = false;
            writeOpening(event.currentTarget.value);
          }}
          onKeyDown={(event) => {
            if (!composing.current && ["ArrowUp", "Escape"].includes(event.key)) {
              event.preventDefault();
              closeOpening();
              title.current?.focus();
            }
          }}
        />
      ) : null}
    </header>
  );
}
