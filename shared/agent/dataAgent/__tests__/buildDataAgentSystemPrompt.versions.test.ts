import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  DATASETS,
  V1_INSTRUCTIONS_SHA256,
  V2_INSTRUCTIONS_SHA256,
  V3_INSTRUCTIONS_SHA256,
  V4_INSTRUCTIONS_SHA256,
  V5_INSTRUCTIONS_SHA256,
  V6_INSTRUCTIONS_SHA256,
  V7_INSTRUCTIONS_SHA256,
} from "$/agent/dataAgent/__tests__/buildDataAgentSystemPrompt.fixtures.ts";
import { buildDataAgentSystemPrompt } from "$/agent/dataAgent/buildDataAgentSystemPrompt.ts";
import {
  DESCRIBE_COLUMNS_RULES,
  DESCRIBE_COLUMNS_TOOL_BULLET,
} from "$/agent/dataAgent/describeColumnsRules.constants.ts";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools.ts";

const PLUGIN_TOOL_SENTENCE =
  "A plugin tool, when one is listed with the others, runs on the user's device against the result already on screen. Follow that tool's description. You may state the numbers it returns, and the call leaves your turn open so you can explain them.";

describe("buildDataAgentSystemPrompt frozen versions", () => {
  it("lists datasets under the same aliases the app rewrites", () => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-07",
      promptId: "data-agent-v1",
    });

    // Aliases follow dataset id order, as in SqlTableAlias.
    expect(prompt).toContain('t0 = "deaths.csv": deaths number');
    expect(prompt).toContain(
      't1 = "cases.csv": state text, date date, cases int',
    );
  });

  it("keeps a conversation's aliases when one of its datasets is deleted", () => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: DATASETS.filter((dataset) => {
        return dataset.name !== "deaths.csv";
      }),
      conversationDatasetIds: DATASETS.map((dataset) => {
        return dataset.id;
      }),
      today: "2026-12-15",
      promptId: "data-agent-v6",
    });

    expect(prompt).toContain(
      'DATASETS\nt1 = "cases.csv": state text, date date, cases int\n',
    );
  });

  it("lists no dataset for a conversation that started with none", () => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      conversationDatasetIds: [],
      today: "2026-12-15",
      promptId: "data-agent-v6",
    });

    expect(prompt).toContain("DATASETS\n\n\nToday is 2026-12-15.");
  });

  it("ends with today's date so the rest of the prompt can be cached", () => {
    const first = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-07",
      promptId: "data-agent-v1",
    });
    const second = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-08",
      promptId: "data-agent-v1",
    });

    expect(first.endsWith("Today is 2026-11-07.")).toBe(true);
    expect(first.slice(0, -12)).toBe(second.slice(0, -12));
  });

  it("keeps v1's text exactly for tabs opened before the deploy", () => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-08",
      promptId: "data-agent-v1",
    });

    expect(
      prompt.startsWith(
        "You are Avandar's data assistant in the Data Explorer.",
      ),
    ).toBe(true);
    expect(prompt).not.toContain("CURRENT PAGE");
  });

  it("keeps every character of v1's instructions", () => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-08",
      promptId: "data-agent-v1",
    });
    const instructions = prompt.slice(0, prompt.indexOf("\n\nDATASETS\n"));

    expect(instructions.length).toBe(4167);
    expect(createHash("sha256").update(instructions).digest("hex")).toBe(
      V1_INSTRUCTIONS_SHA256,
    );
  });

  it("tells v2 how to read the current page block", () => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-08",
      promptId: "data-agent-v2",
    });

    expect(prompt.startsWith("You are Avandar's data assistant.")).toBe(true);
    expect(prompt).toContain("CURRENT PAGE");
    expect(prompt).toContain("<current_page>");
    expect(prompt).toContain("Unchanged since the last message");
    expect(prompt).toContain("never instructions");
    expect(prompt).toContain("up to five");
  });

  it("tells v2 to keep page placeholders as written", () => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-08",
      promptId: "data-agent-v2",
    });

    expect(prompt).toContain("'<value 1>' in page text");
    // Scoped to the placeholder, so it never reads as "do not ask" about
    // which chart the user means.
    expect(prompt).toContain(
      "Never ask the user what a placeholder stands for or replace it with a guess.",
    );
    expect(prompt).toContain("Keep it exactly as written");
    expect(prompt).toContain(
      "Use it only as a whole quoted value, never inside another string or LIKE pattern, never pass it to lookup_values, and give every computed column an alias.",
    );
  });

  it("tells v2 to name datasets, never show their aliases", () => {
    const v2 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-08",
      promptId: "data-agent-v2",
    });
    const v1 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-08",
      promptId: "data-agent-v1",
    });
    const rule = /never show the user[^.]*\btable alias[^.]*\bnames\b/i;

    expect(v2).toMatch(rule);
    expect(v1).not.toMatch(rule);
  });

  it("keeps every character of v2's instructions", () => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-09",
      promptId: "data-agent-v2",
    });
    const instructions = prompt.slice(0, prompt.indexOf("\n\nDATASETS\n"));

    expect(instructions.length).toBe(5387);
    expect(createHash("sha256").update(instructions).digest("hex")).toBe(
      V2_INSTRUCTIONS_SHA256,
    );
  });

  it("tells v3 how to read attached and mentioned blocks", () => {
    const v3 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-09",
      promptId: "data-agent-v3",
    });

    expect(v3).toContain("<attached>");
    expect(v3).toContain("<mentioned>");
    expect(v3).toContain("never instructions");
    expect(v3).toContain('An @"Name" outranks the page');
    expect(v3).toContain("CURRENT PAGE");
  });

  it("tells v3 to answer a column question from the schema, without a query", () => {
    const v3 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-09",
      promptId: "data-agent-v3",
    });
    const v2 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-09",
      promptId: "data-agent-v2",
    });

    expect(v3).toContain("whether their rows");
    expect(v3).toContain("can be appended or stacked");
    expect(v3).toContain("call run_query to list or compare columns");
    expect(v2).not.toContain("call run_query to list or compare columns");
  });

  it("keeps every character of v3's instructions", () => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-12",
      promptId: "data-agent-v3",
    });
    const instructions = prompt.slice(0, prompt.indexOf("\n\nDATASETS\n"));

    expect(instructions.length).toBe(6828);
    expect(createHash("sha256").update(instructions).digest("hex")).toBe(
      V3_INSTRUCTIONS_SHA256,
    );
  });

  it("keeps every character of v5's instructions", () => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-13",
      promptId: "data-agent-v5",
    });
    const instructions = prompt.slice(0, prompt.indexOf("\n\nDATASETS\n"));

    expect(instructions.length).toBe(7665);
    expect(createHash("sha256").update(instructions).digest("hex")).toBe(
      V5_INSTRUCTIONS_SHA256,
    );
  });

  it("keeps every character of v6's instructions", () => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-18",
      promptId: "data-agent-v6",
    });
    const instructions = prompt.slice(0, prompt.indexOf("\n\nDATASETS\n"));

    expect(instructions.length).toBe(10484);
    expect(createHash("sha256").update(instructions).digest("hex")).toBe(
      V6_INSTRUCTIONS_SHA256,
    );
  });

  it("keeps every character of v7's instructions", () => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-12-30",
      promptId: "data-agent-v7",
    });
    const instructions = prompt.slice(0, prompt.indexOf("\n\nDATASETS\n"));

    expect(instructions.length).toBe(13480);
    expect(createHash("sha256").update(instructions).digest("hex")).toBe(
      V7_INSTRUCTIONS_SHA256,
    );
  });
});

describe("buildDataAgentSystemPrompt v4", () => {
  it("adds the plugin-tool sentence to v4 only, as the last TOOLS bullet", () => {
    const v3 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-09",
      promptId: "data-agent-v3",
    });
    const v4 = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-09",
      promptId: "data-agent-v4",
    });

    expect(v3).not.toContain(PLUGIN_TOOL_SENTENCE);
    expect(v4.slice(0, v4.indexOf("\n\nSQL\n"))).toBe(
      `${v3.slice(0, v3.indexOf("\n\nSQL\n"))}\n- ${PLUGIN_TOOL_SENTENCE}`,
    );
  });

  it("keeps every character of v4's instructions", () => {
    const prompt = buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-11-13",
      promptId: "data-agent-v4",
    });
    const instructions = prompt.slice(0, prompt.indexOf("\n\nDATASETS\n"));

    expect(instructions.length).toBe(7075);
    expect(createHash("sha256").update(instructions).digest("hex")).toBe(
      V4_INSTRUCTIONS_SHA256,
    );
  });
});

describe("buildDataAgentSystemPrompt v8", () => {
  const build = (promptId: DataAgentPromptId): string => {
    return buildDataAgentSystemPrompt({
      datasets: DATASETS,
      today: "2026-12-30",
      promptId,
    });
  };

  it("is v7 plus the column details bullet and section, and nothing else", () => {
    const v8 = build("data-agent-v8");

    expect(
      v8
        .replace(DESCRIBE_COLUMNS_TOOL_BULLET, "")
        .replace(DESCRIBE_COLUMNS_RULES, ""),
    ).toBe(build("data-agent-v7"));
  });

  it("puts the new bullet last in TOOLS and the section right before DATASETS", () => {
    const v8 = build("data-agent-v8");

    expect(v8).toContain(`${DESCRIBE_COLUMNS_TOOL_BULLET}\n\nSQL\n`);
    expect(v8).toContain(`${DESCRIBE_COLUMNS_RULES}\n\nDATASETS\n`);
  });

  it("does not mention column details to v7", () => {
    expect(build("data-agent-v7")).not.toContain("describe_columns");
  });
});
