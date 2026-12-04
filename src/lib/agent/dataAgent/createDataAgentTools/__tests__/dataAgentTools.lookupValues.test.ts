import { describe, expect, it, vi } from "vitest";
import {
  ALIASES,
  createCodedDatasets,
  createHost,
  DATASET_ID,
  textOf,
} from "@/lib/agent/dataAgent/createDataAgentTools/__tests__/dataAgentTools.fixtures";
import { createLookupValuesTool } from "@/lib/agent/dataAgent/createDataAgentTools/lookupValuesTool";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";

describe("lookup_values", () => {
  it("answers an exact match on the device, without a card", async () => {
    const state = createDataAgentRunState();
    const host = createHost({
      readColumnValues: vi.fn().mockResolvedValue(["United Kingdom"]),
    });
    const tool = createLookupValuesTool({
      host,
      aliases: ALIASES,
      datasets: [],
      state,
    });

    const result = await tool.execute("call-1", {
      table: "t0",
      column: "country",
      values: [{ named: "UK", forms: ["United Kingdom"] }],
      question: "Which of these is the UK?",
    });

    expect(host.askUser).not.toHaveBeenCalled();
    expect(textOf(result)).toContain('"UK" is stored as "United Kingdom"');
    expect(state.valuesSentToModel).toEqual(["United Kingdom"]);
  });

  it("shows a card and ends the turn when the browser defers the answer", async () => {
    const state = createDataAgentRunState();
    const host = createHost({
      readColumnValues: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValue(["Youth Mentoring", "Youth Sports"]),
      askUser: vi.fn().mockResolvedValue({ kind: "deferred" }),
    });
    const tool = createLookupValuesTool({
      host,
      aliases: ALIASES,
      datasets: [],
      state,
    });

    const result = await tool.execute("call-1", {
      table: "t0",
      column: "program",
      values: [{ named: "youth program", forms: [] }],
      question: "Which of these is the youth program?",
    });

    expect(host.askUser).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "values",
        options: ["Youth Mentoring", "Youth Sports"],
      }),
    );
    expect(result.terminate).toBe(true);
    expect(state.valuesSentToModel).toEqual([]);
  });

  it("answers a label from the column's code list with its code, without a query", async () => {
    const state = createDataAgentRunState();
    const host = createHost();
    const tool = createLookupValuesTool({
      host,
      aliases: ALIASES,
      datasets: [
        {
          id: DATASET_ID,
          name: "deaths.csv",
          columns: [
            {
              name: "GENDER",
              dataType: "bigint",
              codes: {
                direction: "decode",
                pairs: [
                  {
                    code: "2",
                    label: "Female",
                    acceptedSpellings: [],
                    isMissing: false,
                  },
                ],
              },
            },
          ],
        },
      ],
      state,
    });

    const result = await tool.execute("call-1", {
      table: "t0",
      column: "GENDER",
      values: [{ named: "female", forms: ["women"] }],
      question: "Which of these is female?",
    });

    expect(textOf(result)).toBe(
      '"female" is stored as code 2 (Female in the column\'s code list).',
    );
    expect(host.readColumnValues).not.toHaveBeenCalled();
    expect(host.approveValuesForModel).not.toHaveBeenCalled();
  });

  it("sends only the value found in the data for approval when a code-list match comes back with it", async () => {
    const state = createDataAgentRunState();
    const host = createHost({
      readColumnValues: vi.fn().mockResolvedValue(["Male"]),
    });
    const tool = createLookupValuesTool({
      host,
      aliases: ALIASES,
      datasets: createCodedDatasets("decode"),
      state,
    });

    const result = await tool.execute("call-1", {
      table: "t0",
      column: "GENDER",
      values: [
        { named: "female", forms: [] },
        { named: "male", forms: ["Male"] },
      ],
      question: "Which of these are female and male?",
    });

    expect(host.approveValuesForModel).toHaveBeenCalledTimes(1);
    expect(host.approveValuesForModel).toHaveBeenCalledWith({
      values: ["Male"],
      reason: "matched_lookup",
    });
    expect(state.valuesSentToModel).toEqual(["Male"]);
    expect(textOf(result)).toContain(
      '"female" is stored as code 2 (Female in the column\'s code list).',
    );
    expect(textOf(result)).toContain('"male" is stored as "Male"');
  });

  it("searches the data for a column that holds labels", async () => {
    const state = createDataAgentRunState();
    const host = createHost({
      readColumnValues: vi.fn().mockResolvedValue(["Female"]),
    });
    const tool = createLookupValuesTool({
      host,
      aliases: ALIASES,
      datasets: createCodedDatasets("encode"),
      state,
    });

    const result = await tool.execute("call-1", {
      table: "t0",
      column: "GENDER",
      values: [{ named: "female", forms: [] }],
      question: "Which of these is female?",
    });

    expect(host.readColumnValues).toHaveBeenCalled();
    expect(textOf(result)).toContain('"female" is stored as "Female"');
    expect(textOf(result)).not.toContain("code list");
  });

  it("finds a padded, upper-case label in the code list", async () => {
    const host = createHost();
    const tool = createLookupValuesTool({
      host,
      aliases: ALIASES,
      datasets: createCodedDatasets("decode"),
      state: createDataAgentRunState(),
    });

    const result = await tool.execute("call-1", {
      table: "t0",
      column: "GENDER",
      values: [{ named: "  FEMALE ", forms: [] }],
      question: "Which of these is female?",
    });

    expect(textOf(result)).toBe(
      '"  FEMALE " is stored as code 2 (Female in the column\'s code list).',
    );
    expect(host.readColumnValues).not.toHaveBeenCalled();
  });

  it("refuses an alias that is not in the schema", async () => {
    const tool = createLookupValuesTool({
      host: createHost(),
      aliases: ALIASES,
      datasets: [],
      state: createDataAgentRunState(),
    });

    await expect(
      tool.execute("call-1", {
        table: "t9",
        column: "country",
        values: [{ named: "UK", forms: [] }],
        question: "Which is the UK?",
      }),
    ).rejects.toThrow('Unknown table alias "t9"');
  });
});
