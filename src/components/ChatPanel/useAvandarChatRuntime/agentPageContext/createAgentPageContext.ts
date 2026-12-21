import {
  extractDashboardTiles,
  extractSavedDashboardTiles,
} from "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/extractDashboardTiles";
import { parseAgentPageRoute } from "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/parseAgentPageRoute";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import type { DataAgentDataset } from "$/agent/dataAgent/buildDataAgentSystemPrompt";
import type {
  AgentPageContext,
  AgentPageTile,
} from "$/agent/pageContext/AgentPageContext";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { AgentPageRoute } from "@/components/ChatPanel/useAvandarChatRuntime/agentPageContext/parseAgentPageRoute";
import type {
  AvaPageData,
  AvaPageGenericData,
} from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

/** Local dashboard Puck data kept on device for per-turn anchor mapping. */
export type AgentLocalDashboardData = {
  readonly dashboardId: string;
  readonly data: AvaPageData;
};

/**
 * Loads names the page state does not hold, with the user's own access. The
 * chat runtime builds one per workspace and passes it in on every turn, so
 * the agent's page block can name the dashboard, map, or case type on
 * screen. `getDashboard` takes a dashboard's id or its slug, since
 * published dashboards open at `/d/<slug>`, and may return the real id.
 */
export type AgentPageNameLoader = {
  getDashboard: (
    idOrSlug: string,
  ) => Promise<{ id?: string; name: string; config: unknown } | undefined>;
  getMapName: (id: string) => Promise<string | undefined>;
  getCaseTypeName: (id: string) => Promise<string | undefined>;
};

type CreateAgentPageContextOptions = {
  pathname: string;
  chatPageContext: ChatPageContext.T;
  dashboardEditorState: Pick<
    DashboardEditorAppState,
    "activeDashboardId" | "editorData"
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

/** Shown when neither the editor nor the saved dashboard has a name. */
const UNTITLED_DASHBOARD_NAME = "Untitled dashboard";

/** Tiles of the editor's live data, or none when they cannot be read. */
function _extractEditorTiles(editorData: unknown): readonly AgentPageTile[] {
  try {
    return extractDashboardTiles(editorData);
  } catch {
    return [];
  }
}

function _safeUpgradeSavedConfig(config: unknown): AvaPageData | undefined {
  try {
    return upgradeAvaPageData(config as AvaPageGenericData);
  } catch {
    return undefined;
  }
}

async function _loadSavedDashboardWithData(options: {
  idOrSlug: string;
  loader: AgentPageNameLoader;
}): Promise<{
  dashboard: AgentPageContext["dashboard"];
  localDashboard?: AgentLocalDashboardData;
}> {
  const { idOrSlug, loader } = options;
  const loaded = await _tryLoad(async () => {
    const dashboard = await loader.getDashboard(idOrSlug);
    if (!dashboard) {
      return undefined;
    }
    const resolvedId = dashboard.id ?? idOrSlug;
    const upgraded = _safeUpgradeSavedConfig(dashboard.config);
    return {
      dashboard: {
        id: resolvedId,
        name: dashboard.name,
        tiles: extractSavedDashboardTiles(dashboard.config),
      },
      ...(upgraded
        ? { localDashboard: { dashboardId: resolvedId, data: upgraded } }
        : {}),
    };
  });
  return loaded ?? { dashboard: undefined };
}

async function _readDashboardWithData(
  options: Readonly<CreateAgentPageContextOptions & { idOrSlug: string }>,
): Promise<{
  dashboard: AgentPageContext["dashboard"];
  localDashboard?: AgentLocalDashboardData;
}> {
  const { idOrSlug } = options;
  const { activeDashboardId, editorData } = options.dashboardEditorState;
  if (activeDashboardId !== idOrSlug || !editorData) {
    return await _loadSavedDashboardWithData({
      idOrSlug,
      loader: options.loader,
    });
  }
  const editorTitle = String(editorData.root?.props?.title ?? "").trim();
  const savedName = editorTitle
    ? undefined
    : (
        await _tryLoad(() => {
          return options.loader.getDashboard(idOrSlug);
        })
      )?.name;
  return {
    dashboard: {
      id: idOrSlug,
      name: editorTitle || savedName || UNTITLED_DASHBOARD_NAME,
      tiles: _extractEditorTiles(editorData),
    },
    localDashboard: { dashboardId: idOrSlug, data: editorData },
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
): Promise<{
  parts: Omit<AgentPageContext, "app">;
  localDashboard?: AgentLocalDashboardData;
}> {
  const { route, chatPageContext, datasets, loader } = options;
  if (route.app === "data-explorer") {
    return {
      parts: {
        dataset: _findDataset({ datasets, id: chatPageContext.openDatasetId }),
        explorer: _readExplorer(chatPageContext),
      },
    };
  }
  if (route.app === "dataset") {
    return { parts: { dataset: _findDataset({ datasets, id: route.id }) } };
  }
  if (route.app === "dashboard") {
    const read = await _readDashboardWithData({
      ...options,
      idOrSlug: route.id,
    });
    return {
      parts: { dashboard: read.dashboard },
      localDashboard: read.localDashboard,
    };
  }
  if (route.app === "map") {
    const map = await _readNamed({ id: route.id, load: loader.getMapName });
    return { parts: { map } };
  }
  if (route.app === "case-type" || route.app === "case") {
    const caseTypeId = route.app === "case" ? route.parentId : route.id;
    return { parts: { caseType: await _readCaseType({ caseTypeId, loader }) } };
  }
  return { parts: {} };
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
 * Reads the agent's page context along with device-local top-level dashboard
 * data (never sent directly to the model) for building per-turn anchors.
 */
export async function createAgentPageContextWithLocalDashboard(
  options: Readonly<CreateAgentPageContextOptions>,
): Promise<{
  pageContext: AgentPageContext;
  localDashboard?: AgentLocalDashboardData;
}> {
  const route = parseAgentPageRoute(options.pathname);
  const { parts, localDashboard } = await _readPageParts({ ...options, route });
  return {
    pageContext: _withoutEmpty({ app: route.app, ...parts }),
    localDashboard,
  };
}

/**
 * What is on screen when the user sends a message, for the agent's page
 * block: the route, the Data Explorer's state, the dashboard editor's live
 * data, and names loaded with the user's access.
 */
export async function createAgentPageContext(
  options: Readonly<CreateAgentPageContextOptions>,
): Promise<AgentPageContext> {
  const { pageContext } =
    await createAgentPageContextWithLocalDashboard(options);
  return pageContext;
}
