import { propEq } from "@avandar/utils";
import { expect, vi } from "vitest";
import type { LocalLlmRequest } from "@/lib/agent/localModels/LocalLlm";

/** A controlled promise for `offlineDataAgent.agentAndRouting.test`. */
export function deferredOfflineRouting<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

/** Asserts the exact successor router payload in the offline abort tests. */
export function expectSuccessorRouterHistory(options: {
  requests: readonly LocalLlmRequest[];
  previousMessage?: string;
  message: string;
}): void {
  const routes = options.requests.filter(propEq("modelId", "router-model"));
  expect(routes).toHaveLength(2);
  const previous = options.previousMessage
    ? `Previous message: ${options.previousMessage}\n`
    : "";
  expect.soft(routes[1]!.messages).toEqual([
    routes[0]!.messages[0],
    {
      role: "user",
      content: `Datasets: us.csv\n${previous}Message: ${options.message}`,
    },
  ]);
}

vi.mock(
  "@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/lib/agent/dataAgent/offline/classifyOfflineMessageHelpers/classifyOfflineMessageHelpers")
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
