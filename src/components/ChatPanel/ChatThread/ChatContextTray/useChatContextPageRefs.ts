import { isPlainObject, isString } from "@avandar/utils";
import { useRouterState } from "@tanstack/react-router";
import { useMemo } from "react";
import { collectDataVizNodes } from "@/clients/dataPages/findDataPageTile/findDataPageTile";
import { parseAgentPageRoute } from "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/parseAgentPageRoute";
import { useChatPageContext } from "@/components/ChatPanel/useChatPageContext";
import { DataPageEditorStateManager } from "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { DataPageEditorAppState } from "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager";

const UUID_SHAPED =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/** Charts from the open data page the picker lists before any search. */
const MAX_PAGE_TILE_REFS = 12;

type BuildChatContextPageRefsOptions = Readonly<{
  pathname: string;
  chatPageContext: ChatPageContext.T;
  dataPageEditorState: Pick<
    DataPageEditorAppState,
    "activeDataPageId" | "editorData"
  >;
}>;

function _hasPrompt(nlQuery: unknown): boolean {
  if (!isPlainObject(nlQuery)) {
    return false;
  }
  const prompt: unknown = nlQuery["prompt"];
  return isString(prompt) && prompt.trim() !== "";
}

function _buildTileRefs({
  dataPageId,
  editorData,
}: {
  dataPageId: string;
  editorData: unknown;
}): Gadget.Ref[] {
  return collectDataVizNodes(editorData)
    .flatMap(({ props }): Gadget.Ref[] => {
      const id = props["id"];
      return isString(id) && _hasPrompt(props["nlQuery"])
        ? [{ gadgetType: "data_page_tile", gadgetId: dataPageId, subId: id }]
        : [];
    })
    .slice(0, MAX_PAGE_TILE_REFS);
}

/** A ref to one gadget by id, or nothing when the id is not a uuid. */
function _buildSingleRef({
  gadgetType,
  id,
}: {
  gadgetType: Gadget.Type;
  id: string | undefined;
}): Gadget.Ref[] {
  return id !== undefined && UUID_SHAPED.test(id)
    ? [{ gadgetType, gadgetId: id.toLowerCase(), subId: null }]
    : [];
}

function _buildDataPageRefs({
  dataPageId,
  editorState,
}: {
  dataPageId: string;
  editorState: BuildChatContextPageRefsOptions["dataPageEditorState"];
}): Gadget.Ref[] {
  const dataPageRefs = _buildSingleRef({
    gadgetType: "data_page",
    id: dataPageId,
  });
  const isEditorOnThisDataPage =
    dataPageRefs.length > 0 && editorState.activeDataPageId === dataPageId;
  return isEditorOnThisDataPage
    ? [
        ...dataPageRefs,
        ..._buildTileRefs({
          dataPageId: dataPageId.toLowerCase(),
          editorData: editorState.editorData,
        }),
      ]
    : dataPageRefs;
}

/**
 * What the context picker lists under "On this page": the open data page
 * and its charts (from the editor's live data, only charts with a prompt,
 * as gadget search does, at most 12), or the open dataset, map, or case
 * type. A data page opened by its published slug lists nothing, since the
 * picker needs its id. A case lists its case type, never the case itself.
 */
export function buildChatContextPageRefs(
  options: BuildChatContextPageRefsOptions,
): Gadget.Ref[] {
  const route = parseAgentPageRoute(options.pathname);
  switch (route.app) {
    case "data_page":
      return _buildDataPageRefs({
        dataPageId: route.id,
        editorState: options.dataPageEditorState,
      });
    case "data-explorer":
      return _buildSingleRef({
        gadgetType: "dataset",
        id: options.chatPageContext.openDatasetId,
      });
    case "dataset":
      return _buildSingleRef({ gadgetType: "dataset", id: route.id });
    case "map":
      return _buildSingleRef({ gadgetType: "map", id: route.id });
    case "case-type":
      return _buildSingleRef({ gadgetType: "concept", id: route.id });
    case "case":
      return _buildSingleRef({ gadgetType: "concept", id: route.parentId });
    default:
      return [];
  }
}

/** The gadgets on the current page that the context picker offers first. */
export function useChatContextPageRefs(): Gadget.Ref[] {
  const pathname = useRouterState({
    select: (state) => {
      return state.location.pathname;
    },
  });
  const chatPageContext = useChatPageContext();
  const { activeDataPageId, editorData } =
    DataPageEditorStateManager.useState();
  return useMemo(() => {
    return buildChatContextPageRefs({
      pathname,
      chatPageContext,
      dataPageEditorState: { activeDataPageId, editorData },
    });
  }, [pathname, chatPageContext, activeDataPageId, editorData]);
}
