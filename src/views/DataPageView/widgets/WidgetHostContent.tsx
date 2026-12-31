import { useCallback, useMemo } from "react";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { GadgetPageContext } from "@/views/DataPageView/gadgets/GadgetPageContext";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { EditorGadget } from "@/views/DataPageView/widgets/EditorGadget";
import { updateGadgetBlock } from "@/views/DataPageView/widgets/updateGadgetBlock";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";
import type { ReactNode } from "react";

type Props = { block: DataPageDocument.GadgetBlock };
/** Supplies stable editing and page context to one gadget. */
export function WidgetHostContent({ block }: Props): ReactNode {
  const { editor, isReadOnly } = useDataPageEditorSession();
  const { id } = block;
  const onChange = useCallback(
    (changes: GadgetBlockChanges, burst?: string) => {
      return updateGadgetBlock(editor, { id, changes, burst });
    },
    [editor, id],
  );
  const gadgetPage = useMemo(() => {
    return {
      getDatasetIds: () => {
        return Array.from(
          new Set(
            DataPageDocument.getGadgetBlocks(
              DataPageEditorAdapter.fromEditor(editor.getJSON()),
            ).flatMap((item) => {
              return (
                GadgetDescriptors.openBlock(item)?.sources.datasetIds ?? []
              );
            }),
          ),
        );
      },
    };
  }, [editor]);
  return (
    <GadgetPageContext.Provider value={gadgetPage}>
      <EditorGadget
        block={block}
        onChange={isReadOnly ? undefined : onChange}
      />
    </GadgetPageContext.Provider>
  );
}
