import { deferredOfflineRouting } from "./offlineDataAgent.agentAndRouting.fixtures";
import type {
  LocalLlm,
  LocalLlmCompletion,
  LocalLlmRequest,
} from "@/lib/agent/localModels/LocalLlm";

/**
 * Kept route, dashboard surface and settlement mode for the hand-off matrix.
 */
export type HandedOffOptions = {
  keptRoute: "chat" | "data";
  surface: "page" | "tray";
  aborts: boolean;
};
/** Model observations and its controllable local answer completion. */
export type HandedOffModel = {
  requests: LocalLlmRequest[];
  gate: ReturnType<typeof deferredOfflineRouting<void>>;
  state: { stage: "kept" | "canceled" | "successor"; answerCount: number };
  llm: LocalLlm;
};

function _completion(text: string): LocalLlmCompletion {
  return { text, promptTokens: 1, completionTokens: 1 };
}

function _answerText(options: {
  model: HandedOffModel;
  keptRoute: HandedOffOptions["keptRoute"];
}): string {
  const { state } = options.model;
  return JSON.stringify(
    options.keptRoute === "data" && state.answerCount === 1
      ? {
          action: "run_query",
          args: {
            sql: 'SELECT 1 FROM "t0"',
            summary: "Read the kept data",
          },
        }
      : {
          action: "reply",
          text: state.stage === "kept" ? "Kept answer" : "Successor answer",
        },
  );
}

async function _canceledCompletion(options: {
  model: HandedOffModel;
  aborts: boolean;
}): Promise<LocalLlmCompletion> {
  await options.model.gate.promise;
  if (!options.aborts) {
    throw new Error("Local model failed after hand-off");
  }
  return _completion('{"action":"reply","text":"Canceled generated answer"}');
}

async function _completeModel(options: {
  model: HandedOffModel;
  request: LocalLlmRequest;
  configuration: HandedOffOptions;
}): Promise<LocalLlmCompletion> {
  const { model, request, configuration } = options;
  model.requests.push(request);
  if (request.modelId === "router-model") {
    return _completion(JSON.stringify({ route: configuration.keptRoute }));
  }
  model.state.answerCount += 1;
  return model.state.stage === "canceled"
    ? _canceledCompletion({ model, aborts: configuration.aborts })
    : _completion(_answerText({ model, keptRoute: configuration.keptRoute }));
}

/** Supplies deterministic local completions while the real Pi stream runs. */
export function makeHandedOffModel(
  configuration: HandedOffOptions,
): HandedOffModel {
  const model: HandedOffModel = {
    requests: [],
    gate: deferredOfflineRouting<void>(),
    state: { stage: "kept", answerCount: 0 },
    llm: {
      complete: (request) => {
        return _completeModel({ model, request, configuration });
      },
    },
  };
  return model;
}
