import { describe, expect, it } from "vitest";
import {
  createHost,
  US,
  WORLD,
} from "@/lib/agent/dataAgent/offline/__tests__/offlineDataAgent.fixtures";
import {
  buildOfflineDataAgentSystemPrompt,
  buildOfflineQuestionMessage,
} from "@/lib/agent/dataAgent/offline/buildOfflineDataAgentSystemPrompt/buildOfflineDataAgentSystemPrompt";
import { findQuestionValues } from "@/lib/agent/dataAgent/offline/findQuestionValues/findQuestionValues";
import { profileOfflineDatasets } from "@/lib/agent/dataAgent/offline/profileOfflineDatasets/profileOfflineDatasets";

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
