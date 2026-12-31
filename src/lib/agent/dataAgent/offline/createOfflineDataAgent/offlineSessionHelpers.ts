import { prop } from "@avandar/utils";
import {
  classifyOfflineMessage,
  type OfflineMessageRoute,
} from "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers";
import {
  profileOfflineDatasets,
  type OfflineDatasetProfile,
} from "@/lib/agent/dataAgent/offline/profileOfflineDatasets/profileOfflineDatasets";
import type { TurnDashboardContext } from "$/agent/pageContext/getDashboardContextFromTurnBlocks/getDashboardContextFromTurnBlocks";
import type { CreateOfflineDataAgentOptions } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";

/** What the offline agent remembers about the last turn its model read. */
export type OfflineTurnState = {
  route: OfflineMessageRoute;
  hasDashboardContext: boolean;
  isDashboardEditTurn: boolean;
  isMapRequest: boolean;
  /** False until the model has read a turn in this session. */
  hasProcessedTurn: boolean;
  /** What the turn's blocks said about the page and the tray. */
  dashboardContext: TurnDashboardContext;
  previousMessage: string | undefined;
};

/** What the offline agent remembers between questions. */
export type OfflineSession = {
  turn: OfflineTurnState;
  profiles?: Promise<OfflineDatasetProfile[]>;
};

/** Throws an AbortError when `signal` is already aborted. */
export function throwIfOfflineAborted(signal: AbortSignal | undefined): void {
  if (!signal?.aborted) {
    return;
  }
  const error = new Error("Aborted");
  error.name = "AbortError";
  throw error;
}

type OfflineRouteLookupOptions = {
  options: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  question: string;
  /** The question with its mention labels neutralized. */
  intentText: string;
  isDashboardEditTurn: boolean;
  isMapRequest: boolean;
  signal?: AbortSignal;
};

/**
 * Finds where a question goes for `prepareOfflineQuestion` without changing
 * what its session last handed to the model. A map request is answered in
 * words, since saved maps cannot be read offline.
 */
export async function getOfflineRouteFromQuestion(
  params: Readonly<OfflineRouteLookupOptions>,
): Promise<OfflineMessageRoute> {
  const { options, session, question, intentText, signal } = params;
  throwIfOfflineAborted(signal);
  if (params.isMapRequest) {
    return "chat";
  }
  if (params.isDashboardEditTurn || !options.models.router) {
    return "data";
  }
  const nextRoute = await classifyOfflineMessage(options.llm, {
    modelId: options.models.router,
    message: question,
    intentText,
    previousMessage: session.turn.previousMessage,
    datasetNames: options.datasets.map(prop("name")),
  });
  throwIfOfflineAborted(signal);
  return nextRoute;
}

/** Profiles datasets once per session and clears cache if aborted or failed. */
export async function loadOfflineProfilesIfNeeded(params: {
  options: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  signal?: AbortSignal;
}): Promise<OfflineDatasetProfile[]> {
  const { options, session, signal } = params;
  if (!session.profiles) {
    const loading = profileOfflineDatasets(
      options.host,
      options.datasets,
      signal,
    );
    session.profiles = loading;
    loading.catch(() => {
      if (session.profiles === loading) {
        session.profiles = undefined;
      }
    });
  }
  return session.profiles;
}
