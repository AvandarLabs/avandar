import { useLingui } from "@lingui/react/macro";
import { Textarea } from "@mantine/core";
import { closeHistory } from "@tiptap/pm/history";
import { TextSelection } from "@tiptap/pm/state";
import { useRef } from "react";
import { PageStartPaste } from "@/views/DataPageView/editor/BlockGuards/PageStartPaste";
import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import css from "@/views/DataPageView/page/PageHeader/OpeningLineInput/OpeningLineInput.module.css";
import type { Editor } from "@tiptap/core";
import type { ReactNode } from "react";

/** Inserts the opening text and its paragraphs in one edit. */
function _insertOpeningText(options: { editor: Editor; text: string }): void {
  const { editor, text } = options;
  const { view } = editor;
  const { schema, tr } = view.state;
  const paragraphs = text.split(/\r\n?|\n/).map((line) => {
    return schema.nodes.paragraph!.create(
      null,
      line ? schema.text(line) : null,
    );
  });
  const end = paragraphs.reduce((size, node) => {
    return size + node.nodeSize;
  }, 0);
  tr.insert(0, paragraphs);
  tr.setSelection(TextSelection.create(tr.doc, end - 1));
  view.dispatch(closeHistory(tr).scrollIntoView());
  focusDataPage(editor);
}

function _onPasteOpening(options: {
  event: React.ClipboardEvent<HTMLTextAreaElement>;
  editor: Editor;
  close: () => void;
}): void {
  const { event, editor, close } = options;
  event.preventDefault();
  const input = event.currentTarget;
  const onPictureInserted = () => {
    if (input.ownerDocument.activeElement === input) {
      close();
      focusDataPage(editor);
    }
  };
  if (
    editor.storage.pictureFiles?.pasteAtPageStart?.(
      event.nativeEvent,
      onPictureInserted,
    )
  ) {
    return;
  }
  if (PageStartPaste.pasteAtPageStart(editor.view, event.nativeEvent)) {
    close();
    focusDataPage(editor);
  }
}

function _createHandlers(options: {
  editor: Editor;
  titleRef: React.RefObject<HTMLTextAreaElement | null>;
  composing: React.RefObject<boolean>;
  onClose: () => void;
}) {
  const { editor, titleRef, composing, onClose } = options;
  const close = () => {
    composing.current = false;
    onClose();
  };
  const writeOpening = (text: string) => {
    if (text) {
      close();
      _insertOpeningText({ editor, text });
    }
  };
  return {
    onBlur: close,
    onPaste: (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
      _onPasteOpening({ event, editor, close });
    },
    onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      if (!composing.current) {
        writeOpening(event.currentTarget.value);
      }
    },
    onCompositionStart: () => {
      composing.current = true;
    },
    onCompositionEnd: (event: React.CompositionEvent<HTMLTextAreaElement>) => {
      composing.current = false;
      writeOpening(event.currentTarget.value);
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (!composing.current && ["ArrowUp", "Escape"].includes(event.key)) {
        event.preventDefault();
        close();
        titleRef.current?.focus();
      }
    },
  };
}

/** Input shown when starting a new opening paragraph above the first block. */
export function OpeningLineInput({
  editor,
  titleRef,
  onClose,
}: {
  editor: Editor;
  titleRef: React.RefObject<HTMLTextAreaElement | null>;
  onClose: () => void;
}): ReactNode {
  const { t } = useLingui();
  const composing = useRef(false);
  const handlers = _createHandlers({ editor, titleRef, composing, onClose });
  return (
    <Textarea
      autoFocus
      rows={1}
      variant="unstyled"
      classNames={{
        root: css.openingLineInput,
        input: css.openingLineInputField,
      }}
      aria-label={t`Opening line`}
      placeholder={t`Write, or press / to add something`}
      {...handlers}
    />
  );
}
