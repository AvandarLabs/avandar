import { useEditorState } from "@tiptap/react";
import { useMemo } from "react";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { useLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/useLiveGadgetDataSource";
import {
  useDataPageAttribute,
  useDataPageEditorSession,
} from "@/views/DataPageView/page/DataPageEditorSession";
import { FilterBar } from "@/views/DataPageView/page/filters/FilterBar/FilterBar";
import { makePageFilterChanges } from "@/views/DataPageView/page/filters/makePageFilterChanges";
import { useCountUnfollowed } from "./useCountUnfollowed";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetSources } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { Editor } from "@tiptap/react";
import type { ReactNode } from "react";

/** The page's gadget blocks, redrawing only when one of them changes. */
function useGadgetBlocks(editor: Editor): DataPageDocument.GadgetBlock[] {
  return useEditorState({
    editor,
    selector: () => {
      const blocks: DataPageDocument.GadgetBlock[] = [];
      editor.state.doc.descendants((node) => {
        if (node.type.name === "gadget") {
          blocks.push(
            DataPageEditorAdapter.fromEditorBlock(
              node.toJSON(),
            ) as DataPageDocument.GadgetBlock,
          );
        }
      });
      return blocks;
    },
  });
}

/** Every source the page reads, listed once for each block that reads it. */
function _getPageSources(
  blocks: readonly DataPageDocument.GadgetBlock[],
): GadgetSources {
  const sources = blocks.flatMap((block) => {
    const opened = GadgetDescriptors.openBlock(block);
    return opened ? [opened.sources] : [];
  });
  return {
    datasetIds: sources.flatMap(({ datasetIds }) => {
      return datasetIds;
    }),
    caseTypeIds: sources.flatMap(({ caseTypeIds }) => {
      return caseTypeIds;
    }),
    mapIds: sources.flatMap(({ mapIds }) => {
      return mapIds;
    }),
  };
}

/** The filters of the open page, under its title. */
export function PageFilterBar(): ReactNode {
  const { editor, isReadOnly } = useDataPageEditorSession();
  const data = useLiveGadgetDataSource();
  const filters = useDataPageAttribute("filters");
  const blocks = useGadgetBlocks(editor);
  const sources = _getPageSources(blocks);
  const choices = useMemo(() => {
    return FilterChoices.fromDefaults(filters);
  }, [filters]);
  const countUnfollowed = useCountUnfollowed({
    data,
    blocks,
    filters,
    sources,
  });
  const changes = makePageFilterChanges(editor);
  const isFiltering = Object.keys(choices).length > 0;

  return (
    <FilterBar
      filters={filters}
      choices={choices}
      data={data}
      onChoose={isReadOnly ? undefined : changes.choose}
      reset={
        !isReadOnly && isFiltering
          ? { label: "clear", onReset: changes.clearAll }
          : undefined
      }
      editing={
        isReadOnly
          ? undefined
          : {
              onAdd: changes.add,
              onChange: changes.change,
              onRemove: changes.remove,
              getSources: () => {
                return sources;
              },
            }
      }
      countUnfollowed={countUnfollowed}
    />
  );
}
