import { describe, expect, it, vi } from "vitest";
import {
  createCodedDataset,
  createHost,
  LINE_LIST,
  US,
  WORLD,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import {
  buildOfflineDataAgentSystemPrompt,
  buildOfflineQuestionMessage,
} from "@/lib/agent/dataAgent/offline/buildOfflineDataAgentSystemPrompt/buildOfflineDataAgentSystemPrompt";
import {
  extractQuestionTerms,
  findQuestionValues,
} from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";
import { profileOfflineDatasets } from "@/lib/agent/dataAgent/offline/profileOfflineDatasets/profileOfflineDatasets";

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

describe("extractQuestionTerms", () => {
  it("keeps place names and capitalized short codes, not common words", () => {
    const terms = extractQuestionTerms("Show us deaths in New York vs the US");

    expect(terms).toContain("New York");
    expect(terms).toContain("US");
    expect(terms).not.toContain("us");
    expect(terms).not.toContain("the");
  });
});

describe("findQuestionValues", () => {
  it("drops a shorter match inside a longer one, such as York in New York", async () => {
    const host = createHost({
      readColumnValues: vi.fn(async (sql: string) => {
        if (sql.includes("concat_ws")) {
          return ["10|50|60"];
        }
        if (!sql.includes("lower(")) {
          return [];
        }
        return sql.includes('"state"') ? ["New York"] : ["York"];
      }),
    });
    const datasets = [
      {
        id: US.id,
        name: "us.csv",
        columns: [
          { name: "state", dataType: "varchar" },
          { name: "county", dataType: "varchar" },
        ],
      },
    ];
    const profiles = await profileOfflineDatasets(host, datasets);

    const matches = await findQuestionValues(host, {
      datasets,
      profiles,
      question: "Cases in New York",
    });

    expect(
      matches.map((match) => {
        return match.storedValue;
      }),
    ).toEqual(["New York"]);
  });

  it("calls onCheckingValues once with no arguments before the first column value lookup", async () => {
    const events: string[] = [];
    const onCheckingValues = vi.fn(() => {
      events.push("checking-values");
    });
    const host = createHost({
      readColumnValues: vi.fn(async () => {
        events.push("read");
        return ["Ohio"];
      }),
    });
    const datasets = [
      {
        id: US.id,
        name: "us.csv",
        columns: [
          { name: "state", dataType: "varchar" },
          { name: "county", dataType: "varchar" },
        ],
      },
    ];
    const profiles = [
      {
        datasetId: US.id,
        rowCount: 10,
        columns: [
          { name: "state", dataType: "varchar", distinctCount: 2 },
          { name: "county", dataType: "varchar", distinctCount: 3 },
        ],
      },
    ];

    await findQuestionValues(host, {
      datasets,
      profiles,
      question: "Cases in Ohio",
      onCheckingValues,
    });

    expect(onCheckingValues).toHaveBeenCalledTimes(1);
    expect(onCheckingValues).toHaveBeenCalledWith();
    expect(events).toEqual(["checking-values", "read", "read"]);
  });

  it("does not call onCheckingValues when no terms or no eligible columns exist", async () => {
    const onCheckingValues = vi.fn();
    const host = createHost({ readColumnValues: vi.fn() });
    const eligibleProfiles = [
      {
        datasetId: US.id,
        rowCount: 10,
        columns: [{ name: "state", dataType: "varchar", distinctCount: 5 }],
      },
    ];

    await findQuestionValues(host, {
      datasets: [US],
      profiles: eligibleProfiles,
      question: "Show total",
      onCheckingValues,
    });

    const ineligibleProfiles = [
      {
        datasetId: US.id,
        rowCount: 10,
        columns: [
          { name: "empty_col", dataType: "varchar", distinctCount: 0 },
          { name: "huge_col", dataType: "varchar", distinctCount: 250_000 },
          { name: "num_col", dataType: "bigint" },
        ],
      },
    ];

    await findQuestionValues(host, {
      datasets: [US],
      profiles: ineligibleProfiles,
      question: "Cases in Ohio",
      onCheckingValues,
    });

    expect(onCheckingValues).not.toHaveBeenCalled();
    expect(host.readColumnValues).not.toHaveBeenCalled();
  });
});

describe("findQuestionValues with code lists", () => {
  it("finds a label in a code list and gives the code to filter on", async () => {
    const host = createHost({
      readColumnValues: vi.fn(async (sql: string) => {
        return sql.includes("concat_ws") ? ["24|2"] : [];
      }),
    });
    const profiles = await profileOfflineDatasets(host, [LINE_LIST]);

    const matches = await findQuestionValues(host, {
      datasets: [LINE_LIST],
      profiles,
      question: "How many female cases were hospitalized?",
    });

    expect(matches).toContainEqual({
      term: "female",
      datasetId: LINE_LIST.id,
      column: "GENDER",
      storedValue: "2",
      codeLabel: "Female",
    });
  });
});

describe("offline prompt with code lists", () => {
  it("lists a coded column's codes and marks a code with no label", async () => {
    const host = createHost({
      readColumnValues: vi.fn(async (sql: string) => {
        return sql.includes("concat_ws") ? ["24|2"] : ["Y", "N"];
      }),
    });
    const profiles = await profileOfflineDatasets(host, [LINE_LIST]);

    const prompt = buildOfflineDataAgentSystemPrompt({
      datasets: [LINE_LIST],
      profiles,
      today: "2026-11-12",
    });

    expect(prompt).toContain(
      '- GENDER bigint, codes: 1 = "Male", 2 = "Female", 9 = (no label) (missing value)',
    );
  });

  it("tells the model the code a label in the question stands for", () => {
    const message = buildOfflineQuestionMessage({
      question: "How many female cases?",
      matches: [
        {
          term: "female",
          datasetId: LINE_LIST.id,
          column: "GENDER",
          storedValue: "2",
          codeLabel: "Female",
        },
      ],
      datasets: [LINE_LIST],
    });

    expect(message).toContain(
      '- "female" is code 2 in t0."GENDER" (2 = Female).',
    );
  });
});

describe("offline prompt code-list limits", () => {
  it("escapes a quote and writes a newline as a space in a code list", () => {
    const { dataset, profile } = createCodedDataset(LINE_LIST.id, "varchar", [
      { code: 'A"1', label: 'Said "yes"\nloudly' },
    ]);

    const prompt = buildOfflineDataAgentSystemPrompt({
      datasets: [dataset],
      profiles: [profile],
      today: "2026-11-12",
    });

    expect(prompt).toContain(
      '- coded varchar, codes: "A\\"1" = "Said \\"yes\\" loudly"',
    );
  });

  it("cuts a long label to 60 characters", () => {
    const { dataset, profile } = createCodedDataset(LINE_LIST.id, "bigint", [
      { code: "1", label: "x".repeat(80) },
    ]);

    const prompt = buildOfflineDataAgentSystemPrompt({
      datasets: [dataset],
      profiles: [profile],
      today: "2026-11-12",
    });

    expect(prompt).toContain(`codes: 1 = "${"x".repeat(57)}..."`);
  });

  it("names coded columns past the code-list budget by name and type", () => {
    const pairs = Array.from({ length: 30 }, (_, index) => {
      return { code: String(index), label: `Label number ${index}` };
    });
    const coded = Array.from({ length: 20 }, (_, index) => {
      return createCodedDataset(
        `dddddddd-${String(index).padStart(4, "0")}-4ddd-8ddd-dddddddddddd`,
        "bigint",
        pairs,
      );
    });

    const prompt = buildOfflineDataAgentSystemPrompt({
      datasets: coded.map(({ dataset }) => {
        return dataset;
      }),
      profiles: coded.map(({ profile }) => {
        return profile;
      }),
      today: "2026-11-12",
    });

    expect(prompt).toContain("  - coded bigint\n");
    expect(prompt).toMatch(
      /\n\(and \d+ more columns with code lists\)\n\nToday/,
    );
  });

  it("lists one label's codes on one line and flags it across datasets", () => {
    const { dataset: first } = createCodedDataset(LINE_LIST.id, "bigint", []);
    const { dataset: second } = createCodedDataset(WORLD.id, "varchar", []);

    const message = buildOfflineQuestionMessage({
      question: "How many female cases?",
      matches: [
        {
          term: "female",
          datasetId: first.id,
          column: "GENDER",
          storedValue: "2",
          codeLabel: "Female",
        },
        {
          term: "female",
          datasetId: second.id,
          column: "sex_cd",
          storedValue: "F",
          codeLabel: "Female",
        },
      ],
      datasets: [first, second],
    });

    expect(message).toMatch(
      /- "female" is code 2 in t\d\."GENDER" \(2 = Female\), code F in t\d\."sex_cd" \(F = Female\)\. This name means different things/,
    );
  });

  it("caps the columns one label lists", () => {
    const matches = Array.from({ length: 8 }, (_, index) => {
      return {
        term: "yes",
        datasetId: LINE_LIST.id,
        column: `flag_${index}`,
        storedValue: "Y",
        codeLabel: "Yes",
      };
    });

    const message = buildOfflineQuestionMessage({
      question: "How many said yes?",
      matches,
      datasets: [LINE_LIST],
    });

    expect(message).toContain('t0."flag_4" (Y = Yes), and 3 more columns.');
    expect(message).not.toContain("flag_5");
  });
});

describe("offline prompt", () => {
  it("lists profiled values and flags a name stored in two kinds of column", async () => {
    const host = createHost();
    const profiles = await profileOfflineDatasets(host, [US, WORLD]);
    const matches = await findQuestionValues(host, {
      datasets: [US, WORLD],
      profiles,
      question: "Cases in Georgia",
    });

    const prompt = buildOfflineDataAgentSystemPrompt({
      datasets: [US, WORLD],
      profiles,
      today: "2026-11-07",
    });
    const message = buildOfflineQuestionMessage({
      question: "Cases in Georgia",
      matches,
      datasets: [US, WORLD],
    });

    expect(prompt).toContain("- date date, 2020-01-01 to 2020-12-31");
    expect(prompt).toContain('- state text, values: "Georgia", "Ohio"');
    expect(message).toContain(
      '"Georgia" is stored in t0."state", t1."country"',
    );
    expect(message).toContain("ask the user which one they mean");
    expect(message).toMatch(/QUESTION\nCases in Georgia$/);
  });

  it("does not flag a value stored in similar columns as ambiguous", () => {
    const message = buildOfflineQuestionMessage({
      question: "Deaths in the US",
      matches: [
        { term: "US", datasetId: US.id, column: "iso2", storedValue: "US" },
        {
          term: "US",
          datasetId: US.id,
          column: "Country_Region",
          storedValue: "US",
        },
        {
          term: "US",
          datasetId: WORLD.id,
          column: "Country/Region",
          storedValue: "US",
        },
      ],
      datasets: [US, WORLD],
    });

    expect(message).not.toContain("ask the user");
  });
});
