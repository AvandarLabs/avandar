import { useLingui } from "@lingui/react/macro";
import { Textarea } from "@mantine/core";
import { useEffect, useRef } from "react";
import {
  getDataPageAttribute,
  setDataPageAttribute,
} from "@/views/DataPageView/editor/dataPageAttributes";
import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import {
  useDataPageAttribute,
  useDataPageEditorSession,
} from "@/views/DataPageView/page/DataPageEditorSession";
import css from "@/views/DataPageView/page/PageHeader/PageTitle/PageTitle.module.css";
import type { Editor } from "@tiptap/react";
import type { KeyboardEvent, ReactNode } from "react";

function _setTitle(options: { editor: Editor; title: string }): void {
  const { editor, title } = options;
  setDataPageAttribute(editor, {
    name: "header",
    value: {
      ...getDataPageAttribute(editor.state, "header"),
      // A title is one line, so pasted line breaks become spaces.
      title: title.replaceAll(/\s*\n\s*/g, " "),
    },
    burst: "title",
  });
}

function _onTitleKeyDown(options: {
  event: KeyboardEvent<HTMLTextAreaElement>;
  editor: Editor;
}): void {
  const { event, editor } = options;
  const { value, selectionEnd } = event.currentTarget;
  const isLeaving =
    event.key === "Enter" ||
    (event.key === "ArrowDown" && selectionEnd === value.length);
  // While composing a character, these keys belong to the input method.
  if (
    isLeaving &&
    !event.nativeEvent.isComposing &&
    event.nativeEvent.keyCode !== 229
  ) {
    event.preventDefault();
    focusDataPage(editor, "start");
  }
}

/**
 * The page's title, edited in place. It is part of the page, so undo covers
 * it. Enter and the down arrow go on to the text. A new page starts here.
 */
export function PageTitle(): ReactNode {
  const { t } = useLingui();
  const { editor, isReadOnly, startInTitle } = useDataPageEditorSession();
  const { title } = useDataPageAttribute("header");
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(
    function focusPageTitle() {
      const field = input.current;
      const isNewPage = editor.isEmpty && !field?.value;
      if (field && !isReadOnly && (startInTitle || isNewPage)) {
        field.focus({ preventScroll: true });
        field.setSelectionRange(field.value.length, field.value.length);
      }
    },
    [editor, isReadOnly, startInTitle],
  );
  return (
    <Textarea
      ref={input}
      variant="unstyled"
      autosize
      minRows={1}
      className={css.pageTitle}
      classNames={{ input: css.pageTitleInput }}
      aria-label={t`Page title`}
      placeholder={t`Page title`}
      data-page-title=""
      readOnly={isReadOnly}
      value={title}
      onChange={(event) => {
        _setTitle({ editor, title: event.currentTarget.value });
      }}
      onKeyDown={(event) => {
        _onTitleKeyDown({ event, editor });
      }}
    />
  );
}
