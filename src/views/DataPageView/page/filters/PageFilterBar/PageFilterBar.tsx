import { useQueryClient } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useEditorState } from "@tiptap/react";
import { useMemo } from "react";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { createLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource";
import { makeGadgetDataRequestFromBlock } from "@/views/DataPageView/gadgets/data/makeGadgetDataRequestFromBlock";
import { makeGadgetResultQueryKey } from "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult";
import {
  useDataPageAttribute,
  useDataPageEditorSession,
} from "@/views/DataPageView/page/DataPageEditorSession";
import { countUnfollowedBlocks } from "@/views/DataPageView/page/filters/countUnfollowedBlocks/countUnfollowedBlocks";
import { FilterBar } from "@/views/DataPageView/page/filters/FilterBar/FilterBar";
import { makePageFilterChanges } from "@/views/DataPageView/page/filters/makePageFilterChanges/makePageFilterChanges";
import { ChartResultMatch } from "@/views/DataPageView/page/filters/useBlockFilterScope/ChartResultMatch";
import { useSourceFields } from "@/views/DataPageView/page/filters/useSourceFields/useSourceFields";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type {
  GadgetSources,
  SourceFields,
} from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type {
  GadgetDataSource,
  GadgetLoad,
} from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { Editor } from "@tiptap/react";
import type { ReactNode } from "react";

const ROOT_ROUTE = getRouteApi("__root__");

/** The page's gadget blocks, redrawing only when one of them changes. */
function _useGadgetBlocks(
  editor: Editor,
): DataPageDocument.GadgetBlock[] {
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

/** A block's result without filters, if something on screen holds it. */
function _useHeldResult(
  data: GadgetDataSource,
): (block: DataPageDocument.GadgetBlock) => QueryResult.T | undefined {
  const { user } = ROOT_ROUTE.useRouteContext();
  const client = useQueryClient();
  return (block) => {
    return ChartResultMatch.getRows(
      client.getQueryData<GadgetLoad>(
        makeGadgetResultQueryKey({
          dataKey: data.key,
          actorId: user?.id,
          request: makeGadgetDataRequestFromBlock(block),
          filters: [],
        }),
      ),
    );
  };
}

/** The filters of the open page, under its title. */
export function PageFilterBar(): ReactNode {
  const { editor, isReadOnly } = useDataPageEditorSession();
  const workspace = useCurrentWorkspace();
  const data = useMemo(() => {
    return createLiveGadgetDataSource({ workspaceId: workspace.id });
  }, [workspace.id]);
  const filters = useDataPageAttribute("filters");
  const blocks = _useGadgetBlocks(editor);
  const sources = _getPageSources(blocks);
  const choices = useMemo(() => {
    return FilterChoices.fromDefaults(filters);
  }, [filters]);
  // Read ahead of any choice, so that the count is known as one is made.
  const { fields } = useSourceFields({
    data,
    sources,
    isEnabled: filters.length > 0,
  });
  const changes = makePageFilterChanges(editor);
  const getResult = _useHeldResult(data);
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
      countUnfollowed={(nextChoices, filterId) => {
        return fields
          ? countUnfollowedBlocks({
              blocks,
              filters,
              fields,
              choices: nextChoices,
              filterId,
              getResult,
            })
          : 0;
      }}
    />
  );
}
