import { vi } from "vitest";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import { createHost, buildTurnTexts, DASHBOARD_PAGE, DASHBOARD, US } from "./offlineDataAgent.fixtures";
import { deferredOfflineRouting } from "./offlineDataAgent.agentAndRouting.fixtures";
import type { LocalLlm, LocalLlmCompletion, LocalLlmRequest } from "@/lib/agent/localModels/LocalLlm";

/** The exact three questions whose committed history the router must follow. */
export const SESSION_QUESTIONS = {
  kept: "covid in a few words",
  canceled: "Rename this dashboard to CanceledSessionTitle",
  successor: "covid in georgia",
};

/** Runs a real offline ask into an answer-model suspension after hand-off. */
export async function prepareHandedOffSession(options: {
  keptRoute: "chat" | "data";
  surface: "page" | "tray";
  aborts: boolean;
}) {
  const requests: LocalLlmRequest[] = [];
  const gate = deferredOfflineRouting<void>();
  const host = createHost();
  let stage: "kept" | "canceled" | "successor" = "kept";
  let answerCount = 0;
  const llm: LocalLlm = {
    complete: async (request): Promise<LocalLlmCompletion> => {
      requests.push(request);
      if (request.modelId === "router-model") {
        return { text: JSON.stringify({ route: options.keptRoute }), promptTokens: 1, completionTokens: 1 };
      }
      answerCount += 1;
      if (stage === "canceled") {
        await gate.promise;
        if (!options.aborts) { throw new Error("Local model failed after hand-off"); }
        return { text: '{"action":"reply","text":"Canceled generated answer"}', promptTokens: 1, completionTokens: 1 };
      }
      const text = options.keptRoute === "data" && answerCount === 1
        ? JSON.stringify({ action: "run_query", args: { sql: 'SELECT 1 FROM "t0"', summary: "Read the kept data" } })
        : JSON.stringify({ action: "reply", text: stage === "kept" ? "Kept answer" : "Successor answer" });
      return { text, promptTokens: 1, completionTokens: 1 };
    },
  };
  const agent = createOfflineDataAgent({
    datasets: [US], host, llm, models: { answer: "answer-model", router: "router-model" }, contextWindow: 8192, today: "2026-12-22",
  });
  await agent.ask(SESSION_QUESTIONS.kept);
  const keptTranscript = structuredClone(agent.agent.state.messages);
  const firstAnswer = requests.find((request) => { return request.modelId === "answer-model"; })!;
  stage = "canceled";
  answerCount = 0;
  const [message] = buildTurnTexts([{
    message: SESSION_QUESTIONS.canceled,
    ...(options.surface === "page" ? { page: DASHBOARD_PAGE } : { attached: [DASHBOARD] }),
  }]);
  const controller = new AbortController();
  const pending = agent.ask(message!, { signal: controller.signal }).then(
    (reply) => { return { reply, error: undefined }; },
    (error: unknown) => { return { reply: undefined, error }; },
  );
  await vi.waitFor(() => {
    const latest = requests.at(-1);
    if (latest?.modelId !== "answer-model") { throw new Error("Waiting for answer model hand-off"); }
    if (!JSON.stringify(latest.messages).includes(SESSION_QUESTIONS.canceled)) { throw new Error("Waiting for canceled question"); }
  });
  const canceledAnswer = requests.at(-1)!;
  const handoffSystem = structuredClone(agent.agent.state.messages.filter((message) => { return message.role === "system"; }));
  return {
    agent, host, requests, keptTranscript, firstAnswer, canceledAnswer, handoffSystem,
    settle: async () => {
      if (options.aborts) { controller.abort(); agent.agent.abort(); }
      gate.resolve();
      return pending;
    },
    successor: async () => {
      stage = "successor"; answerCount = 0;
      return agent.ask("<current_page>Unchanged since the last message.</current_page>\n\n<attached>Unchanged since the last message.</attached>\n\n" + SESSION_QUESTIONS.successor);
    },
  };
}
