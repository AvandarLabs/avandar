import { useCallback } from "react";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { EditorGadget } from "@/views/DataPageView/widgets/EditorGadget";
import { updateGadgetBlock } from "@/views/DataPageView/widgets/updateGadgetBlock";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";
import type { ReactNode } from "react";

type Props = { block: DataPageDocument.GadgetBlock };

/** One gadget with a way to change it that stays the same between redraws. */
export function WidgetHostContent({ block }: Props): ReactNode {
  const { editor } = useDataPageEditorSession();
  const { id } = block;
  const onChange = useCallback(
    (changes: GadgetBlockChanges) => {
      updateGadgetBlock(editor, { id, changes });
    },
    [editor, id],
  );
  return <EditorGadget block={block} onChange={onChange} />;
}
