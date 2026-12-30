import "./runDataAgentTurn.mentions.setup";
import { afterEach, expect, it, vi } from "vitest";
import { clarificationAnswerToLine } from "$/utils/chat/clarificationAnswerFormat";
import { makeAliasHistoryHarness } from "./runDataAgentTurn.aliasHistory.fixtures";
import { askMock } from "./runDataAgentTurn.mentions.fixtures";

afterEach(() => {
  vi.clearAllMocks();
});

it("keeps the initial shadow guard and kept recap when the first cold ask aborts", async () => {
  const harness = makeAliasHistoryHarness({});
  const line = clarificationAnswerToLine({
    kind: "preset",
    value: "[dashboard 1]",
  });
  const abort = new AbortController();
  askMock.mockImplementationOnce(async ({ message }: { message: string }) => {
    harness.prompts.push(message);
    abort.abort();
    return { text: "Canceled first ask" };
  });
  await expect(harness.run(line, { signal: abort.signal })).resolves.toEqual({
    content: [],
  });
  await harness.run(line);
  const retry = harness.prompts[1]!;
  expect.soft(harness.outcomes).toEqual(["card_shown"]);
  expect.soft(harness.submit).not.toHaveBeenCalled();
  expect.soft(JSON.stringify(harness.read())).toBe(harness.initial);
  expect.soft(retry).toContain("[Clarification answer: [earlier dashboard]]");
  expect(
    retry.match(/User: Inspect the previous dashboard/g) ?? [],
  ).toHaveLength(1);
  expect(
    retry.match(/Assistant: Added to \[earlier dashboard\]\./g) ?? [],
  ).toHaveLength(1);
});
