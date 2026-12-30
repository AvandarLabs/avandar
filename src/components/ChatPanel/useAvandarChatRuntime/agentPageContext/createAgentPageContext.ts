import {
  extractDataPageTiles,
  extractSavedDataPageTiles,
} from "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/extractDataPageTiles";
import { parseAgentPageRoute } from "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/parseAgentPageRoute";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type {
  AgentPageContext,
  AgentPageTile,
} from "$/agent/pageContext/AgentPageContext";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { AgentPageRoute } from "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/parseAgentPageRoute";
import type { DataPageEditorAppState } from "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager";

/**
 * Loads names the page state does not hold, with the user's own access. The
 * chat runtime builds one per workspace and passes it in on every turn, so
 * the agent's page block can name the data page, map, or case type on
 * screen. `getDataPage` takes a data page's id or its slug, since
 * published data pages open at `/d/<slug>`, and may return the real id.
 */
export type AgentPageNameLoader = {
  getDataPage: (
    idOrSlug: string,
  ) => Promise<{ id?: string; name: string; config: unknown } | undefined>;
  getMapName: (id: string) => Promise<string | undefined>;
  getCaseTypeName: (id: string) => Promise<string | undefined>;
};

type CreateAgentPageContextOptions = {
  pathname: string;
  chatPageContext: ChatPageContext.T;
  dataPageEditorState: Pick<
    DataPageEditorAppState,
    "activeDataPageId" | "editorData"
  >;
  datasets: readonly DataAgentDataset[];
  loader: AgentPageNameLoader;
};

/** A name the page can do without: a failed load leaves it out. */
async function _tryLoad<T>(load: () => Promise<T>): Promise<T | undefined> {
  try {
    return await load();
  } catch {
    return undefined;
  }
}

function _findDataset(options: {
  datasets: readonly DataAgentDataset[];
  id: string | undefined;
}): AgentPageContext["dataset"] {
  const { datasets, id } = options;
  const dataset = datasets.find((candidate) => {
    return candidate.id === id;
  });
  return dataset ? { id: dataset.id, name: dataset.name } : undefined;
}

/** Shown when neither the editor nor the saved data page has a name. */
const UNTITLED_DATA_PAGE_NAME = "Untitled dashboard";

/** Tiles of the editor's live data, or none when they cannot be read. */
function _extractEditorTiles(editorData: unknown): readonly AgentPageTile[] {
  try {
    return extractDataPageTiles(editorData);
  } catch {
    return [];
  }
}

async function _loadSavedDataPage(options: {
  idOrSlug: string;
  loader: AgentPageNameLoader;
}): Promise<AgentPageContext["data_page"]> {
  const { idOrSlug, loader } = options;
  return await _tryLoad(async () => {
    const dataPage = await loader.getDataPage(idOrSlug);
    return dataPage
      ? {
          id: dataPage.id ?? idOrSlug,
          name: dataPage.name,
          tiles: extractSavedDataPageTiles(dataPage.config),
        }
      : undefined;
  });
}

async function _readDataPage(
  options: Readonly<CreateAgentPageContextOptions & { idOrSlug: string }>,
): Promise<AgentPageContext["data_page"]> {
  const { idOrSlug } = options;
  const { activeDataPageId, editorData } = options.dataPageEditorState;
  if (activeDataPageId !== idOrSlug || !editorData) {
    return await _loadSavedDataPage({ idOrSlug, loader: options.loader });
  }
  const editorTitle = String(editorData.root?.props?.title ?? "").trim();
  const savedName = editorTitle
    ? undefined
    : (
        await _tryLoad(() => {
          return options.loader.getDataPage(idOrSlug);
        })
      )?.name;
  return {
    id: idOrSlug,
    name: editorTitle || savedName || UNTITLED_DATA_PAGE_NAME,
    tiles: _extractEditorTiles(editorData),
  };
}

async function _readNamed(options: {
  id: string | undefined;
  load: (id: string) => Promise<string | undefined>;
}): Promise<{ id: string; name: string } | undefined> {
  const { id, load } = options;
  if (!id) {
    return undefined;
  }
  const name = await _tryLoad(() => {
    return load(id);
  });
  return name ? { id, name } : undefined;
}

function _readCaseType(options: {
  caseTypeId: string;
  loader: AgentPageNameLoader;
}): Promise<AgentPageContext["caseType"]> {
  const { caseTypeId, loader } = options;
  return _readNamed({
    id: caseTypeId,
    load: (id) => {
      return loader.getCaseTypeName(id);
    },
  });
}

function _readExplorer(
  chatPageContext: ChatPageContext.T,
): AgentPageContext["explorer"] {
  return {
    ...(chatPageContext.lastSql ? { sql: chatPageContext.lastSql } : {}),
    resultColumns: chatPageContext.lastResultColumns ?? [],
  };
}

async function _readPageParts(
  options: Readonly<CreateAgentPageContextOptions & { route: AgentPageRoute }>,
): Promise<Omit<AgentPageContext, "app">> {
  const { route, chatPageContext, datasets, loader } = options;
  switch (route.app) {
    case "data-explorer":
      return {
        dataset: _findDataset({
          datasets,
          id: chatPageContext.openDatasetId,
        }),
        explorer: _readExplorer(chatPageContext),
      };
    case "dataset":
      return { dataset: _findDataset({ datasets, id: route.id }) };
    case "data_page":
      return {
        dataPage: await _readDataPage({ ...options, idOrSlug: route.id }),
      };
    case "map":
      return {
        map: await _readNamed({
          id: route.id,
          load: (id) => {
            return loader.getMapName(id);
          },
        }),
      };
    case "case-type":
      return {
        caseType: await _readCaseType({ caseTypeId: route.id, loader }),
      };
    case "case":
      return {
        caseType: await _readCaseType({ caseTypeId: route.parentId, loader }),
      };
    default:
      return {};
  }
}

/** Drops keys whose value is undefined, so contexts compare cleanly. */
function _withoutEmpty(context: AgentPageContext): AgentPageContext {
  return Object.fromEntries(
    Object.entries(context).filter(([, value]) => {
      return value !== undefined;
    }),
  ) as AgentPageContext;
}

/**
 * What is on screen when the user sends a message, for the agent's page
 * block: the route, the Data Explorer's state, the data page editor's live
 * data, and names loaded with the user's access. A name that fails to load
 * is left out rather than failing the turn. A case contributes only its
 * case type, never the case's own name.
 */
export async function createAgentPageContext(
  options: Readonly<CreateAgentPageContextOptions>,
): Promise<AgentPageContext> {
  const route = parseAgentPageRoute(options.pathname);
  const parts = await _readPageParts({ ...options, route });
  return _withoutEmpty({ app: route.app, ...parts });
}
