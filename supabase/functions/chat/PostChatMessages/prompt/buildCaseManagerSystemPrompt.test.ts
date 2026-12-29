import { buildCaseManagerSystemPrompt } from "@sbfn/chat/PostChatMessages/prompt/buildCaseManagerSystemPrompt.ts";
import { describe, expect, it } from "vitest";

describe("buildCaseManagerSystemPrompt", () => {
  it("tells the model to open with a case-type question and Volunteer/Donor fallback", () => {
    const prompt = buildCaseManagerSystemPrompt({
      datasets: [],
      columns: [],
      concepts: [],
    });

    expect(prompt).toContain("Which case type would you like to");
    expect(prompt).toContain("Volunteer");
    expect(prompt).toContain("Donor");
    expect(prompt).not.toContain("I want to define a new case type");
  });

  it("opens in the app's language with a translated question and options", () => {
    const prompt = buildCaseManagerSystemPrompt({
      datasets: [],
      columns: [],
      concepts: [],
      appLocale: "es",
    });

    expect(prompt).toContain(
      "Until the user types a message, write in Spanish.",
    );
    expect(prompt).toContain("a natural translation of it");
    expect(prompt).toContain("translated the same way: Volunteer, Donor");
  });

  it("directs the model to the draft card instead of persisting directly", () => {
    const prompt = buildCaseManagerSystemPrompt({
      datasets: [],
      columns: [],
      concepts: [],
    });

    expect(prompt).toContain("proposeCaseType");
    expect(prompt).toContain("Do not call `createCaseTypes`");
  });

  it("tells the model to draw a case type from several datasets", () => {
    const prompt = buildCaseManagerSystemPrompt({
      datasets: [],
      columns: [],
      concepts: [],
    });

    expect(prompt).toContain("A case type is NOT a view of one dataset");
    expect(prompt).toContain("sourceDatasets");
    expect(prompt).toContain(
      "Never confine a draft to the dataset the user happened to name",
    );
  });

  it("warns that a source without a usable join key must be left out", () => {
    const prompt = buildCaseManagerSystemPrompt({
      datasets: [],
      columns: [],
      concepts: [],
    });

    expect(prompt).toContain("leave that dataset out");
    expect(prompt).toContain("unqueryable");
  });

  it("lists the dataset columns the draft may reference", () => {
    const prompt = buildCaseManagerSystemPrompt({
      datasets: [{ id: "dataset-1", name: "long-us-deaths.csv" }],
      columns: [
        {
          dataset_id: "dataset-1",
          id: "column-1",
          name: "state",
          data_type: "varchar",
        },
      ],
      concepts: [],
    });

    expect(prompt).toContain("long-us-deaths.csv id=dataset-1");
    expect(prompt).toContain("state (varchar id=column-1)");
  });

  it("asks for a described status set when the domain implies a workflow", () => {
    const prompt = buildCaseManagerSystemPrompt({
      datasets: [],
      columns: [],
      concepts: [],
    });

    expect(prompt).toContain("fill `statuses`");
    expect(prompt).toContain("`defaultStatusName`");
    expect(prompt).toContain("one-sentence description");
  });

  it("tells the model every case type already has a built-in status", () => {
    const prompt = buildCaseManagerSystemPrompt({
      datasets: [],
      columns: [],
      concepts: [],
    });

    expect(prompt).toContain('never propose an attribute named "status"');
  });

  it("no longer suggests a manual-entry triage status", () => {
    const prompt = buildCaseManagerSystemPrompt({
      datasets: [],
      columns: [],
      concepts: [],
    });

    expect(prompt).not.toContain("triage status");
  });

  it("tells the model which column types each value rule needs", () => {
    const prompt = buildCaseManagerSystemPrompt({
      datasets: [],
      columns: [],
      concepts: [],
    });

    expect(prompt).toContain(
      "sum and avg only work on bigint and double columns",
    );
    expect(prompt).toContain(
      "compare alphabetically, ignoring case and accents",
    );
  });

  it("tells the model when a field should keep every value", () => {
    const prompt = buildCaseManagerSystemPrompt({
      datasets: [],
      columns: [],
      concepts: [],
    });

    expect(prompt).toContain("Set `valueShape` to `list` only when");
    expect(prompt).toContain("always for the label column and every join key");
  });

  it("tells the model to keep a value per period when the user asks for one", () => {
    const prompt = buildCaseManagerSystemPrompt({
      datasets: [],
      columns: [],
      concepts: [],
    });

    expect(prompt).toContain('`valueShape: "bucketed_list"`');
    expect(prompt).toContain("per day, week, month, quarter, or year");
    expect(prompt).toContain(
      "Never make a per-period field the label or a join key",
    );
  });
});
