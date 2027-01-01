import { EditorContent } from "@tiptap/react";
import { useLayoutEffect, useRef } from "react";
import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import { BlankPageChoices } from "@/views/DataPageView/page/BlankPageChoices/BlankPageChoices";
import { BlockHandles } from "@/views/DataPageView/page/BlockHandles/BlockHandles";
import { useBlockHandles } from "@/views/DataPageView/page/BlockHandles/useBlockHandles/useBlockHandles";
import { BlockMenu } from "@/views/DataPageView/page/BlockMenu/BlockMenu";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import css from "@/views/DataPageView/page/PageBody/PageBody.module.css";
import { PageOverlays } from "@/views/DataPageView/page/PageOverlays/PageOverlays";
import { TextToolbar } from "@/views/DataPageView/page/TextToolbar/TextToolbar";
import { WidgetHostLayer } from "@/views/DataPageView/widgets/WidgetHostLayer";
import type { Editor } from "@tiptap/react";
import type { ReactNode, RefObject } from "react";

/** Puts the caret in a blank line at the end of the page. */
function _writeAtEnd(editor: Editor): void {
  const { state, view } = editor;
  const { doc, schema } = state;
  const isEndBlank =
    doc.lastChild?.type.name === "paragraph" &&
    doc.lastChild.content.size === 0;
  if (!isEndBlank) {
    view.dispatch(
      state.tr.insert(doc.content.size, schema.nodes.paragraph!.create()),
    );
  }
  focusDataPage(editor, "end");
}

function useBodyDropTarget(editor: Editor): RefObject<HTMLDivElement | null> {
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const area = body.current;
    return area
      ? editor.storage.pictureFiles?.listenForBodyFileDrops?.(area)
      : undefined;
  }, [editor]);
  return body;
}

/**
 * The blocks of an open page, with everything drawn over them: handles, the
 * text toolbar, the block menu and the live gadgets.
 */
export function PageBody(): ReactNode {
  const { editor, isReadOnly } = useDataPageEditorSession();
  const body = useBodyDropTarget(editor);
  const { line, inner, onPointerMove, onPointerLeave, onHandlesFocusChange } =
    useBlockHandles(editor);
  return (
    <div
      ref={body}
      className={css.pageBody}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      <div className={css.pageBodyEditorBox}>
        <EditorContent editor={editor} className={css.pageBodyEditor} />
        {isReadOnly ? null : (
          <>
            <BlockHandles
              line={line}
              inner={inner}
              onFocusChange={onHandlesFocusChange}
            />
            <TextToolbar />
            <BlockMenu />
            <PageOverlays />
          </>
        )}
      </div>
      <WidgetHostLayer />
      {isReadOnly ? null : (
        <>
          <BlankPageChoices />
          <div
            aria-hidden
            className={css.pageBodyEnd}
            onMouseDown={(event) => {
              event.preventDefault();
              _writeAtEnd(editor);
            }}
          />
        </>
      )}
    </div>
  );
}
