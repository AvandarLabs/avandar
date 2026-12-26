import { EditorContent } from "@tiptap/react";
import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import { BlankPageChoices } from "@/views/DataPageView/page/BlankPageChoices/BlankPageChoices";
import { BlockHandles } from "@/views/DataPageView/page/BlockHandles/BlockHandles";
import { useBlockHandles } from "@/views/DataPageView/page/BlockHandles/useBlockHandles";
import { BlockMenu } from "@/views/DataPageView/page/BlockMenu/BlockMenu";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import css from "@/views/DataPageView/page/PageBody.module.css";
import { PageOverlays } from "@/views/DataPageView/page/PageOverlays";
import { TextToolbar } from "@/views/DataPageView/page/TextToolbar/TextToolbar";
import { WidgetHostLayer } from "@/views/DataPageView/widgets/WidgetHostLayer";
import type { Editor } from "@tiptap/react";
import type { ReactNode } from "react";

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

/**
 * The blocks of an open page, with everything drawn over them: handles, the
 * text toolbar, the block menu and the live gadgets.
 */
export function PageBody(): ReactNode {
  const { editor, isReadOnly } = useDataPageEditorSession();
  const { block, onPointerMove, onPointerLeave, onHandlesFocusChange } =
    useBlockHandles(editor);
  return (
    <div
      className={css.body}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      <div className={css.editorBox}>
        <EditorContent editor={editor} className={css.editor} />
        {isReadOnly ? null : (
          <>
            {block ? (
              <BlockHandles
                block={block}
                onFocusChange={onHandlesFocusChange}
              />
            ) : null}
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
            className={css.end}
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
