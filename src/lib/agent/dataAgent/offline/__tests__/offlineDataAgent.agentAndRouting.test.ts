import { describe, expect, it, vi } from "vitest";
import {
  createHost,
  createLlm,
  buildTurnTexts,
  DASHBOARD_PAGE,
  US,
  WORLD,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import { classifyOfflineMessage, routeOfflineMessageByRules } from "@/lib/agent/dataAgent/offline/classifyOfflineMessage/classifyOfflineMessage";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import type { LocalLlmCompletion, LocalLlmRequest } from "@/lib/agent/localModels/LocalLlm";

function _deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => { resolve = settle; });
  return { promise, resolve };
}

function _expectSuccessorRouterHistory(options: {
  requests: readonly LocalLlmRequest[];
  previousMessage?: string;
  message: string;
}): void {
  const routes = options.requests.filter((request) => request.modelId === "router-model");
  expect(routes).toHaveLength(2);
  const previous = options.previousMessage ? `Previous message: ${options.previousMessage}\n` : "";
  expect.soft(routes[1]!.messages).toEqual([
    routes[0]!.messages[0],
    { role: "user", content: `Datasets: us.csv\n${previous}Message: ${options.message}` },
  ]);
}

vi.mock(
  "@/lib/agent/dataAgent/offline/classifyOfflineMessage/classifyOfflineMessage",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/lib/agent/dataAgent/offline/classifyOfflineMessage/classifyOfflineMessage")
      >();
    return {
      ...actual,
      classifyOfflineMessage: vi.fn(actual.classifyOfflineMessage),
    };
  },
);

vi.mock(
  "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues")
      >();
    return {
      ...actual,
      findQuestionValues: vi.fn(actual.findQuestionValues),
    };
  },
);

describe("createOfflineDataAgent", () => {
  const MODELS = { answer: "answer-model", router: "router-model" };

  it("leaves initial router history empty when the first profile is canceled", async () => {
    const profile = _deferred<string[]>();
    const host = createHost();
    const readColumnValues = vi.fn(host.readColumnValues).mockImplementationOnce(() => profile.promise);
    const { llm, requests } = createLlm([
      '{"route":"data"}', '{"route":"chat"}',
      '{"action":"reply","text":"Successor answer"}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US], host: { ...host, readColumnValues }, llm,
      models: MODELS, contextWindow: 8192, today: "2026-12-21",
    });
    const controller = new AbortController();
    const routeIndex = vi.mocked(classifyOfflineMessage).mock.calls.length;
    const canceled = agent.ask("covid during cancellation", { signal: controller.signal });
    await vi.waitFor(() => expect(classifyOfflineMessage).toHaveBeenCalledTimes(routeIndex + 1));
    await vi.mocked(classifyOfflineMessage).mock.results[routeIndex]!.value;
    expect(readColumnValues).toHaveBeenCalledTimes(1);
    expect(requests[0]?.modelId).toBe("router-model");
    controller.abort();
    profile.resolve(["120|2|2020-01-01|2020-12-31"]);
    await expect(canceled).rejects.toMatchObject({ name: "AbortError" });
    expect(readColumnValues).toHaveBeenCalledTimes(1);

    const successor = await agent.ask("covid after cancellation");
    expect(successor.text).toBe("Successor answer");
    _expectSuccessorRouterHistory({ requests, message: "covid after cancellation" });
    expect(readColumnValues.mock.calls.filter(([sql]) => sql.includes("concat_ws"))).toHaveLength(2);
    expect(readColumnValues).toHaveBeenCalledTimes(3);
  });

  it("keeps the last handed-off message and data reply gate after canceled dashboard value matching", async () => {
    const match = _deferred<string[]>();
    const host = createHost();
    let deferLookup = false;
    const readColumnValues = vi.fn((sql: string) => {
      return deferLookup && sql.includes("lower(") ? match.promise : host.readColumnValues(sql);
    });
    const { llm, requests } = createLlm([
      '{"route":"chat"}', '{"action":"reply","text":"Kept answer"}',
      '{"route":"data"}',
      JSON.stringify({ action: "run_query", args: { sql: 'SELECT 1 FROM "t0"', summary: "Successor query" } }),
      '{"action":"reply","text":"Successor answer"}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US], host: { ...host, readColumnValues }, llm,
      models: MODELS, contextWindow: 8192, today: "2026-12-21",
    });
    await agent.ask("covid in a few words");
    deferLookup = true;
    const controller = new AbortController();
    const [dashboardEdit] = buildTurnTexts([{ message: "Rename this dashboard to CancelledName", page: DASHBOARD_PAGE }]);
    const canceled = agent.ask(dashboardEdit!, { signal: controller.signal });
    await vi.waitFor(() => expect(readColumnValues.mock.calls.some(([sql]) => sql.includes("lower("))).toBe(true));
    controller.abort();
    deferLookup = false;
    match.resolve([]);
    await expect(canceled).rejects.toMatchObject({ name: "AbortError" });
    expect(requests).toHaveLength(2);

    const successor = await agent.ask("covid in georgia");
    expect(successor.text).toBe("Successor answer");
    _expectSuccessorRouterHistory({ requests, previousMessage: "covid in a few words", message: "covid in georgia" });
    const answers = requests.filter((request) => request.modelId === "answer-model");
    expect(answers).toHaveLength(3);
    expect(JSON.stringify(answers[1]!.jsonSchema)).not.toContain('"reply"');
    expect(JSON.stringify(answers[1]!.jsonSchema)).not.toContain('"rename_dashboard"');
    expect(JSON.stringify(answers[1]!.jsonSchema)).not.toContain('"add_dashboard_block"');
    expect(JSON.stringify(answers[2]!.jsonSchema)).toContain('"reply"');
    expect(answers[1]!.messages[0]!.content).not.toContain("CancelledName");
  });

  it.each([true, false])("observes an early profile rejection without changing history, aborted=%s", async (isAborted) => {
    const route = _deferred<LocalLlmCompletion>();
    const host = createHost();
    const readColumnValues = vi.fn(host.readColumnValues).mockRejectedValueOnce(new Error("Profile failed before routing"));
    const { llm, requests } = createLlm([
      '{"route":"chat"}', '{"action":"reply","text":"Successor answer"}',
    ]);
    const complete = llm.complete;
    let isFirstRoute = true;
    llm.complete = (request) => {
      if (request.modelId === "router-model" && isFirstRoute) {
        isFirstRoute = false;
        requests.push(request);
        return route.promise;
      }
      return complete(request);
    };
    const agent = createOfflineDataAgent({
      datasets: [US], host: { ...host, readColumnValues }, llm,
      models: MODELS, contextWindow: 8192, today: "2026-12-21",
    });
    const controller = new AbortController();
    const canceled = agent.ask("covid during rejection", { signal: controller.signal });
    const settled = expect(canceled).rejects.toMatchObject(
      isAborted ? { name: "AbortError" } : { message: "Profile failed before routing" },
    );
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    // Let Node report any unobserved concurrent rejection before routing ends.
    await new Promise<void>((resolve) => { setTimeout(resolve, 0); });
    if (isAborted) {
      controller.abort();
    }
    route.resolve({ text: '{"route":"data"}', promptTokens: 1, completionTokens: 1 });
    await settled;

    const successor = await agent.ask("covid after rejection");
    expect(successor.text).toBe("Successor answer");
    _expectSuccessorRouterHistory({ requests, message: "covid after rejection" });
    expect(readColumnValues.mock.calls.filter(([sql]) => sql.includes("concat_ws"))).toHaveLength(2);
  });

  it("keeps one system prompt across questions so it stays cached", async () => {
    const { llm, requests } = createLlm([
      '{"action":"run_query","args":{"sql":"SELECT 1 FROM \\"t0\\"","summary":"Ohio."}}',
      '{"action":"reply","text":"Done."}',
      '{"action":"run_query","args":{"sql":"SELECT 2 FROM \\"t0\\"","summary":"Utah."}}',
      '{"action":"reply","text":"Done."}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US, WORLD],
      host: createHost(),
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
    });

    await agent.ask("How many cases in Ohio?");
    await agent.ask("How many cases in Georgia?");

    const firstCall = requests[0]!.messages;
    const laterCall = requests[2]!.messages;
    expect(laterCall.slice(0, firstCall.length)).toEqual(firstCall);
  });

  it("makes a data question run a query, then shows the model its rows", async () => {
    const { llm, requests } = createLlm([
      '{"action":"run_query","args":{"sql":"SELECT 1 FROM \\"t0\\"","summary":"All cases."}}',
      '{"action":"reply","text":"There were 42 cases."}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US, WORLD],
      host: createHost(),
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
    });

    const reply = await agent.ask("How many cases in Ohio?");

    expect(requests[0]?.modelId).toBe("answer-model");
    expect(JSON.stringify(requests[0]?.jsonSchema)).not.toContain('"reply"');
    expect(JSON.stringify(requests[1]?.jsonSchema)).toContain('"reply"');
    expect(requests[1]?.messages.at(-1)?.content).toContain("cases\n42");
    expect(reply.text).toBe("There were 42 cases.");
  });

  it("asks the router model only when rules cannot tell", async () => {
    const { llm, requests } = createLlm([
      '{"route":"chat"}',
      '{"action":"reply","text":"It is a virus."}',
    ]);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
    });

    const reply = await agent.ask("covid in a few words");

    expect(requests[0]?.modelId).toBe("router-model");
    expect(JSON.stringify(requests[1]?.jsonSchema)).toContain('"reply"');
    expect(reply.text).toBe("It is a virus.");
  });

  it("lets a greeting be answered in words without asking the router", async () => {
    const { llm, requests } = createLlm(['{"action":"reply","text":"Hello!"}']);
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm,
      models: MODELS,
      contextWindow: 8192,
      today: "2026-11-07",
    });

    const reply = await agent.ask("hi there");

    expect(requests).toHaveLength(1);
    expect(JSON.stringify(requests[0]?.jsonSchema)).toContain('"reply"');
    expect(reply.text).toBe("Hello!");
  });

  it("rejects with the engine's error when the local model fails", async () => {
    const agent = createOfflineDataAgent({
      datasets: [US],
      host: createHost(),
      llm: {
        complete: async () => {
          throw new Error(
            "Prompt tokens exceed context window size: number of prompt tokens: 9000",
          );
        },
      },
      models: { answer: "answer-model" },
      contextWindow: 8192,
      today: "2026-11-07",
    });

    // The chat turns this message into its "too long" reply.
    await expect(agent.ask("hi there")).rejects.toThrow(/context window/);
  });
});

describe("routeOfflineMessageByRules", () => {
  it.each([
    ["hi there", "chat"],
    ["Thanks!", "chat"],
    ["How do I import a file?", "chat"],
    ["thanks, now show it by week", "data"],
    ["Total covid cases in New York in 2021", "data"],
    ["covid in georgia", undefined],
  ])("routes %j as %s", (message, route) => {
    expect(routeOfflineMessageByRules(message, ["us.csv"])).toBe(route);
  });
});
