import {
  classifyOfflineMessage,
  type OfflineMessageRoute,
} from "@/lib/agent/dataAgent/offline/classifyOfflineMessage/classifyOfflineMessage";
import {
  profileOfflineDatasets,
  type OfflineDatasetProfile,
} from "@/lib/agent/dataAgent/offline/profileOfflineDatasets/profileOfflineDatasets";
import type { TurnDashboardContext } from "$/agent/pageContext/getDashboardContextFromTurnBlocks/getDashboardContextFromTurnBlocks";
import type { CreateOfflineDataAgentOptions } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";

/** What the offline agent remembers between questions. */
export type OfflineSession = {
  route: { current: OfflineMessageRoute };
  hasDashboardContext: boolean;
  isDashboardEditTurn: boolean;
  dashboardContext: TurnDashboardContext;
  profiles?: Promise<OfflineDatasetProfile[]>;
  previousMessage?: string;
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

type ResolveOfflineRouteForTurnOptions = {
  options: Readonly<CreateOfflineDataAgentOptions>;
  session: OfflineSession;
  question: string;
  isDashboardEditTurn: boolean;
  signal?: AbortSignal;
};

/**
 * Resolves a question's route for `_prepareQuestion` without changing what its
 * session last handed to the model.
 */
export async function resolveOfflineRouteForTurn(
  params: ResolveOfflineRouteForTurnOptions,
): Promise<OfflineMessageRoute> {
  const { options, session, question, isDashboardEditTurn, signal } = params;
  if (isDashboardEditTurn) {
    throwIfOfflineAborted(signal);
    return "data";
  }
  const nextRoute = options.models.router
    ? await classifyOfflineMessage(options.llm, {
        modelId: options.models.router,
        message: question,
        previousMessage: session.previousMessage,
        datasetNames: options.datasets.map((dataset) => {
          return dataset.name;
        }),
      })
    : "data";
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
