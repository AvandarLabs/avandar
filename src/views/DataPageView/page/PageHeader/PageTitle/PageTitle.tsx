import { useLingui } from "@lingui/react/macro";
import { Textarea } from "@mantine/core";
import { useEffect } from "react";
import {
  getDataPageAttribute,
  setDataPageAttribute,
} from "@/views/DataPageView/editor/dataPageAttributes";
import {
  useDataPageAttribute,
  useDataPageEditorSession,
} from "@/views/DataPageView/page/DataPageEditorSession";
import css from "@/views/DataPageView/page/PageHeader/PageTitle/PageTitle.module.css";
import type { Editor } from "@tiptap/react";
import type { KeyboardEvent, ReactNode, RefObject } from "react";

type Props = {
  input: RefObject<HTMLTextAreaElement | null>;
  onEnterBody: () => void;
};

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
  onEnterBody: () => void;
}): void {
  const { event, onEnterBody } = options;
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
    onEnterBody();
  }
}

type UsePageTitleFocusOptions = {
  editor: Editor;
  input: Props["input"];
  isReadOnly: boolean;
  startInTitle: ReturnType<typeof useDataPageEditorSession>["startInTitle"];
  titleSelectAllConsumed: RefObject<boolean>;
};

function usePageTitleFocus({
  editor,
  input,
  isReadOnly,
  startInTitle,
  titleSelectAllConsumed,
}: Readonly<UsePageTitleFocusOptions>): void {
  useEffect(
    function focusPageTitle() {
      const field = input.current;
      const isNewPage = editor.isEmpty && !field?.value;
      const selectAll =
        startInTitle === "select-all" && !titleSelectAllConsumed.current;
      if (
        field &&
        !isReadOnly &&
        (startInTitle === true || selectAll || isNewPage)
      ) {
        field.focus({ preventScroll: true });
        field.setSelectionRange(
          selectAll ? 0 : field.value.length,
          field.value.length,
        );
        if (selectAll) {
          titleSelectAllConsumed.current = true;
        }
      }
    },
    [editor, input, isReadOnly, startInTitle, titleSelectAllConsumed],
  );
}

/**
 * The page's title, edited in place. It is part of the page, so undo covers
 * it. Enter and the down arrow go on to the text. A new page starts here.
 */
export function PageTitle({ input, onEnterBody }: Props): ReactNode {
  const { t } = useLingui();
  const { editor, isReadOnly, startInTitle, titleSelectAllConsumed } =
    useDataPageEditorSession();
  const { title } = useDataPageAttribute("header");
  usePageTitleFocus({
    editor,
    input,
    isReadOnly,
    startInTitle,
    titleSelectAllConsumed,
  });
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
        _onTitleKeyDown({ event, onEnterBody });
      }}
    />
  );
}
