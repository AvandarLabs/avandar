import { vi } from "vitest";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { makeHandedOffModel } from "./offlineDataAgent.abortSession.model.fixtures";
import {
  createHost,
  buildTurnTexts,
  DASHBOARD_PAGE,
  DASHBOARD,
  US,
} from "./offlineDataAgent.fixtures";
import type {
  HandedOffModel,
  HandedOffOptions,
} from "./offlineDataAgent.abortSession.model.fixtures";
import type {
  DataAgent,
  DataAgentReply,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { LocalLlmRequest } from "@/lib/agent/localModels/LocalLlm";

/** The exact three questions whose committed history the router must follow. */
export const SESSION_QUESTIONS = {
  /** Non-dashboard question committed before the controlled hand-off. */
  kept: "covid in a few words",
  /** Dashboard edit whose handed-off answer is suspended. */
  canceled: "Rename this dashboard to CanceledSessionTitle",
  /** Ambiguous question routed after the suspended ask settles. */
  successor: "covid in georgia",
};
type Transcript = DataAgent["agent"]["state"]["messages"];
type OfflineAskSettlement =
  | { reply: DataAgentReply; error: undefined }
  | { reply: undefined; error: unknown };
type DeferredOfflineAsk = {
  controller: AbortController;
  pending: Promise<OfflineAskSettlement>;
  canceledAnswer: LocalLlmRequest;
  handoffSystem: Transcript;
};
type SessionControls = {
  settle: () => Promise<OfflineAskSettlement>;
  successor: () => Promise<DataAgentReply>;
};
type HandedOffSession = SessionControls & {
  agent: DataAgent;
  host: DataAgentHost;
  requests: LocalLlmRequest[];
  keptTranscript: Transcript;
  firstAnswer: LocalLlmRequest;
  canceledAnswer: LocalLlmRequest;
  handoffSystem: Transcript;
};

function _createSessionAgent(options: {
  host: DataAgentHost;
  model: HandedOffModel;
}): DataAgent {
  return createOfflineDataAgent({
    datasets: [US],
    host: options.host,
    llm: options.model.llm,
    models: { answer: "answer-model", router: "router-model" },
    contextWindow: 8192,
    today: "2026-12-22",
  });
}

async function _waitForHandOff(requests: LocalLlmRequest[]): Promise<void> {
  await vi.waitFor(() => {
    const latest = requests.at(-1);
    if (latest?.modelId !== "answer-model") {
      throw new Error("Waiting for answer model hand-off");
    }
    if (!JSON.stringify(latest.messages).includes(SESSION_QUESTIONS.canceled)) {
      throw new Error("Waiting for canceled question");
    }
  });
}

function _dashboardMessage(surface: HandedOffOptions["surface"]): string {
  return buildTurnTexts([
    {
      message: SESSION_QUESTIONS.canceled,
      ...(surface === "page"
        ? { page: DASHBOARD_PAGE }
        : { attached: [DASHBOARD] }),
    },
  ])[0]!;
}

async function _startDeferredAsk(options: {
  agent: DataAgent;
  model: HandedOffModel;
  surface: HandedOffOptions["surface"];
}): Promise<DeferredOfflineAsk> {
  const { agent, model, surface } = options;
  model.state.stage = "canceled";
  model.state.answerCount = 0;
  const controller = new AbortController();
  const pending = agent
    .ask(_dashboardMessage(surface), { signal: controller.signal })
    .then(
      (reply): OfflineAskSettlement => {
        return { reply, error: undefined };
      },
      (error: unknown): OfflineAskSettlement => {
        return { reply: undefined, error };
      },
    );
  await _waitForHandOff(model.requests);
  return {
    controller,
    pending,
    canceledAnswer: model.requests.at(-1)!,
    handoffSystem: structuredClone(
      agent.agent.state.messages.filter((transcriptMessage) => {
        return transcriptMessage.role === "system";
      }),
    ),
  };
}

function _sessionControls(options: {
  agent: DataAgent;
  model: HandedOffModel;
  deferred: DeferredOfflineAsk;
  aborts: boolean;
}): SessionControls {
  const { agent, model, deferred, aborts } = options;
  return {
    settle: async (): Promise<OfflineAskSettlement> => {
      if (aborts) {
        deferred.controller.abort();
        agent.agent.abort();
      }
      model.gate.resolve();
      return deferred.pending;
    },
    successor: async (): Promise<DataAgentReply> => {
      model.state.stage = "successor";
      model.state.answerCount = 0;
      return agent.ask(
        "<current_page>Unchanged since the last message.</current_page>\n\n<attached>Unchanged since the last message.</attached>\n\n" +
          SESSION_QUESTIONS.successor,
      );
    },
  };
}

/** Runs a real offline ask into an answer-model suspension after hand-off. */
export async function prepareHandedOffSession(
  options: HandedOffOptions,
): Promise<HandedOffSession> {
  const model = makeHandedOffModel(options);
  const host = createHost();
  const agent = _createSessionAgent({ host, model });
  await agent.ask(SESSION_QUESTIONS.kept);
  const keptTranscript = structuredClone(agent.agent.state.messages);
  const firstAnswer = model.requests.find((request) => {
    return request.modelId === "answer-model";
  })!;
  const deferred = await _startDeferredAsk({
    agent,
    model,
    surface: options.surface,
  });
  return {
    agent,
    host,
    requests: model.requests,
    keptTranscript,
    firstAnswer,
    canceledAnswer: deferred.canceledAnswer,
    handoffSystem: deferred.handoffSystem,
    ..._sessionControls({ agent, model, deferred, aborts: options.aborts }),
  };
}
