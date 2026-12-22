import "./runDataAgentTurn.mentions.setup";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clarificationAnswerToLine } from "$/utils/chat/clarificationAnswerFormat";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { resolveClarificationAnswer } from "@/components/ChatPanel/PendingClarificationBlock/resolveClarificationAnswer";
import { makeAliasHistoryHarness } from "./runDataAgentTurn.aliasHistory.fixtures";
import { DASHBOARD_ID } from "./runDataAgentTurn.fixtures";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { StoredChatThread } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import type { ChatModelRunResult } from "@assistant-ui/react";

afterEach(() => {
  vi.clearAllMocks();
});

function _storedPresetRecord(): StoredChatThread {
  return {
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Add notes to the previous dashboard" },
        ],
      },
      {
        role: "assistant",
        content: [],
        status: { type: "complete", reason: "stop" },
      },
    ],
    pendingClarification: {
      question: "Which dashboard?",
      responseShape: {
        kind: "fixed_options",
        options: ["[dashboard 1]"],
        multi: false,
      },
      turnNumber: 1,
    },
  };
}

async function _restorePresetAnswer(): Promise<{
  restored: StoredChatThread;
  line: string;
}> {
  const identity = {
    workspaceId: "alias-preset-workspace",
    userId: "alias-user",
  };
  expect(
    ChatThreadStore.writeRecord({
      ...identity,
      ..._storedPresetRecord(),
    }),
  ).toBe(true);
  const restored = ChatThreadStore.readRecord(identity);
  ChatThreadStore.clear(identity);
  expect(JSON.stringify(restored.messages)).not.toMatch(
    /\[\s*dashboard\s+\d+\s*\]/i,
  );
  const request = restored.pendingClarification;
  if (request?.responseShape.kind !== "fixed_options") {
    throw new Error("The restored thread must carry its fixed-options card");
  }
  const answer = await resolveClarificationAnswer({
    answer: { kind: "preset", value: request.responseShape.options[0]! },
    request,
    userId: undefined,
    workspaceId: identity.workspaceId as Workspace.Id,
  });
  if (!answer) {
    throw new Error("The restored preset must be approved for submission");
  }
  return { restored, line: clarificationAnswerToLine(answer) };
}

describe("hosted dashboard history through the persisted-thread adapter path", () => {
  it.each([false, true])(
    "guards a restored preset-only alias until its initial ask commits, aborted=%s",
    async (aborted) => {
      const { restored, line } = await _restorePresetAnswer();
      const harness = makeAliasHistoryHarness({ storedThread: restored });
      const abort = new AbortController();
      let result: ChatModelRunResult | undefined;
      if (aborted) {
        await expect(
          harness.run(line, {
            signal: abort.signal,
            afterTool: () => {
              abort.abort();
            },
          }),
        ).rejects.toMatchObject({ name: "AbortError" });
      } else {
        result = await harness.run(line);
      }
      expect(harness.outcomes).toEqual(["card_shown"]);
      expect(harness.submit).not.toHaveBeenCalled();
      expect(JSON.stringify(harness.read())).toBe(harness.initial);
      expect(harness.prompts[0]).toContain(
        "[Clarification answer: [earlier dashboard]]",
      );
      expect(harness.prompts[0]).not.toContain("Assistant: Added to");
      if (aborted) {
        result = await harness.run(line);
        expect(harness.outcomes).toEqual(["card_shown", "card_shown"]);
        expect(harness.prompts[1]).toContain(
          "[Clarification answer: [earlier dashboard]]",
        );
        expect(harness.submit).not.toHaveBeenCalled();
        expect(JSON.stringify(harness.read())).toBe(harness.initial);
      }
      expect(
        result?.content?.filter((part) => {
          return part.type === "data";
        }),
      ).toEqual([
        expect.objectContaining({
          data: expect.objectContaining({
            candidates: [{ id: DASHBOARD_ID, name: "Current dashboard" }],
          }),
        }),
      ]);
      await harness.run("Now add a heading to [dashboard 1]", {
        continueThread: true,
      });
      expect(harness.outcomes.at(-1)).toBe("added_to_editor");
      expect(harness.submit).toHaveBeenCalledTimes(1);
      expect(harness.read()?.content[0]?.props).toMatchObject({
        text: "Notes",
      });
      expect(harness.prompts.at(-1)).not.toContain(
        "Earlier in this conversation:",
      );
    },
  );

  it.each([
    "[earlier dashboard]",
    "[earlier dashboard] dashboard",
    "[ EARLIER   DASHBOARD ] DASHBOARD",
  ])(
    "keeps the retired marker inert for a hosted request %s",
    async (requested) => {
      const harness = makeAliasHistoryHarness({
        pageName: "[earlier dashboard]",
      });
      const result = await harness.run("Add a note to it", {
        requested,
      });
      expect(harness.prompts[0]).toContain(
        "Assistant: Added to [earlier dashboard].",
      );
      expect(harness.prompts[0]).not.toContain(
        "Assistant: Added to [dashboard 1].",
      );
      expect(harness.outcomes).toEqual(["not_found"]);
      expect(harness.submit).not.toHaveBeenCalled();
      expect(JSON.stringify(harness.read())).toBe(harness.initial);
      expect(
        result.content?.filter((part) => {
          return part.type === "data";
        }),
      ).toHaveLength(0);
    },
  );

  it.each(["exact", "suffix", "spaced"])(
    "keeps an overlapping retired name inert when the model echoes the actual %s marker",
    async (variant) => {
      const harness = makeAliasHistoryHarness({
        pageName: "[earlier dashboard].",
        earlierAssistant: "Added to [dashboard 7].",
      });
      let outcome: string | undefined;
      harness.setModelScript(async (host) => {
        const marker = harness.prompts
          .at(-1)
          ?.match(/Assistant: Added to (\[[^\n]+?\])(?:\.|\n)/)?.[1];
        if (!marker) {
          throw new Error("The model must echo the emitted history marker");
        }
        const requested =
          variant === "spaced"
            ? `${marker.replace("dashboard", " DASHBOARD ")} DASHBOARD`
            : `${marker}${variant === "suffix" ? " dashboard" : ""}`;
        const result = await host.addDashboardBlock?.({
          dashboard: requested,
          block: { kind: "HeadingBlock", text: "Notes" },
        });
        outcome = result?.kind;
        return { text: "Done." };
      });
      const result = await harness.run("Add a note to it");
      expect(harness.prompts[0]).toContain("Assistant: Added to [dashboard]\n");
      expect(harness.prompts[0]).not.toContain(
        "Assistant: Added to [dashboard 1]",
      );
      expect(outcome).toBe("not_found");
      expect(harness.submit).not.toHaveBeenCalled();
      expect(JSON.stringify(harness.read())).toBe(harness.initial);
      expect(
        result.content?.filter((part) => {
          return part.type === "data";
        }),
      ).toHaveLength(0);
    },
  );

  it("conceals an entire registered name overlapping a reserved marker in display-only history", async () => {
    const name = "Cases_Alice [earlier dashboard] Q4";
    const harness = makeAliasHistoryHarness({
      pageName: name,
      displayAssistant: `Earlier we discussed ${name} in detail.`,
    });
    harness.setModelScript(async () => {
      return { text: "Summarized." };
    });
    await harness.run("Summarize the previous discussion");
    expect(harness.prompts[0]).toContain(
      "Assistant: Earlier we discussed [dashboard] in detail.",
    );
    expect(harness.prompts[0]).not.toMatch(/Cases_Alice|Q4/);
    expect(harness.prompts[0]).not.toContain(
      "Assistant: Earlier we discussed [dashboard 1]",
    );
  });

  it("keeps the latest typed literal name unchanged while its page name is formatted by id", async () => {
    const name = "Cases_Alice [earlier dashboard] Q4";
    const harness = makeAliasHistoryHarness({ pageName: name, history: false });
    harness.setModelScript(async () => {
      return { text: "Summarized." };
    });
    const question = `Summarize ${name}`;
    await harness.run(question);
    expect(harness.prompts[0]).toContain('Dashboard: "[dashboard 1]"');
    expect(harness.prompts[0]?.split(name)).toHaveLength(2);
    expect(harness.prompts[0]).toContain(question);
  });

  it.each(["", "\n(Matched automatically to your candidate values.)"])(
    "neutralizes a persisted latest preset pick and requires confirmation for its adversarial numeric replay, note=%s",
    async (note) => {
      const harness = makeAliasHistoryHarness({});
      const line = `${clarificationAnswerToLine({ kind: "preset", value: "[dashboard 1]" })}${note}`;
      const result = await harness.run(line);
      expect(harness.prompts[0]).toContain(
        "[Clarification answer: [earlier dashboard]]",
      );
      expect(harness.prompts[0]).toContain(
        `[Clarification answer: [earlier dashboard]]${note}`,
      );
      expect(harness.outcomes).toEqual(["card_shown"]);
      expect(harness.submit).not.toHaveBeenCalled();
      expect(JSON.stringify(harness.read())).toBe(harness.initial);
      expect(
        result.content?.filter((part) => {
          return part.type === "data";
        }),
      ).toEqual([
        expect.objectContaining({
          data: expect.objectContaining({
            candidates: [{ id: DASHBOARD_ID, name: "Current dashboard" }],
          }),
        }),
      ]);
    },
  );

  it.each(["typed", "custom"])(
    "delivers an unshadowed fresh %s alias immediately to the current editor",
    async (kind) => {
      const harness = makeAliasHistoryHarness({ history: false });
      const typed = "Add a heading to [dashboard 1]";
      const question =
        kind === "custom"
          ? clarificationAnswerToLine({ kind: "custom", text: typed })
          : typed;
      await harness.run(question);
      expect(harness.prompts[0]).toContain(question);
      expect(harness.outcomes).toEqual(["added_to_editor"]);
      expect(harness.submit).toHaveBeenCalledTimes(1);
      expect(harness.read()?.content[0]?.props).toMatchObject({
        text: "Notes",
      });
    },
  );

  it("keeps a cold retried typed literal while shadowing its earlier numeric alias", async () => {
    const harness = makeAliasHistoryHarness({});
    const question = 'Add a heading to "[dashboard 1]"';
    await harness.run(question);
    expect(harness.prompts[0]).toContain(question);
    expect(harness.outcomes).toEqual(["card_shown"]);
    expect(harness.submit).not.toHaveBeenCalled();
    expect(JSON.stringify(harness.read())).toBe(harness.initial);
  });

  it.each(["typed", "custom"])(
    "keeps a fresh %s literal for the two-candidate alias collision picker",
    async (kind) => {
      const harness = makeAliasHistoryHarness({
        history: kind === "custom",
        candidates: [
          { id: DASHBOARD_ID, name: "Current dashboard" },
          { id: "literal-dashboard", name: "[dashboard 1]" },
        ],
      });
      const question =
        kind === "custom"
          ? clarificationAnswerToLine({
              kind: "custom",
              text: 'Use "[dashboard 1]"',
            })
          : 'Use "[dashboard 1]"';
      const result = await harness.run(question);
      expect(harness.prompts[0]).toContain(question);
      expect(harness.outcomes).toEqual(["card_shown"]);
      expect(harness.submit).not.toHaveBeenCalled();
      expect(
        result.content?.filter((part) => {
          return part.type === "data";
        }),
      ).toEqual([
        expect.objectContaining({
          data: expect.objectContaining({
            candidates: [
              { id: DASHBOARD_ID, name: "Current dashboard" },
              { id: "literal-dashboard", name: "[dashboard 1]" },
            ],
          }),
        }),
      ]);
    },
  );

  it("neutralizes an earlier stale clarification while leaving the latest typed question intact", async () => {
    const earlier = clarificationAnswerToLine({
      kind: "preset",
      value: "[dashboard 1]",
    });
    const harness = makeAliasHistoryHarness({ earlierUser: earlier });
    await harness.run("Continue", { requested: "[earlier dashboard]" });
    expect(harness.prompts[0]).toContain(
      "User: [Clarification answer: [earlier dashboard]]",
    );
    expect(harness.prompts[0]).toContain("Continue");
    expect(harness.outcomes).toEqual(["not_found"]);
    expect(harness.submit).not.toHaveBeenCalled();
  });

  it("allows immediate delivery on a warm subsequent ask while its original shadow set remains", async () => {
    const harness = makeAliasHistoryHarness({});
    await harness.run(
      clarificationAnswerToLine({ kind: "preset", value: "[dashboard 1]" }),
    );
    expect(harness.outcomes).toEqual(["card_shown"]);
    await harness.run("Now add a heading to it", { continueThread: true });
    expect(harness.outcomes).toEqual(["card_shown", "added_to_editor"]);
    expect(harness.submit).toHaveBeenCalledTimes(1);
    expect(harness.read()?.content[0]?.props).toMatchObject({ text: "Notes" });
    expect(harness.prompts[1]).not.toContain("Earlier in this conversation:");
  });
});
