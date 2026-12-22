import "./runDataAgentTurn.mentions.setup";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clarificationAnswerToLine } from "$/utils/chat/clarificationAnswerFormat";
import { makeAliasHistoryHarness } from "./runDataAgentTurn.aliasHistory.fixtures";
import { DASHBOARD_ID } from "./runDataAgentTurn.fixtures";

afterEach(() => {
  vi.clearAllMocks();
});

describe("hosted dashboard history through the persisted-thread adapter path", () => {
  it("keeps the retired marker inert when the current dashboard has that exact name", async () => {
    const harness = makeAliasHistoryHarness({
      pageName: "[earlier dashboard]",
    });
    const result = await harness.run("Add a note to it", {
      requested: "[earlier dashboard]",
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

  it("delivers an unshadowed fresh typed alias immediately to the current editor", async () => {
    const harness = makeAliasHistoryHarness({ history: false });
    const question = "Add a heading to [dashboard 1]";
    await harness.run(question);
    expect(harness.prompts[0]).toContain(question);
    expect(harness.outcomes).toEqual(["added_to_editor"]);
    expect(harness.submit).toHaveBeenCalledTimes(1);
    expect(harness.read()?.content[0]?.props).toMatchObject({ text: "Notes" });
  });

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
