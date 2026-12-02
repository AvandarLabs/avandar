import { describe, expect, it } from "vitest";
import {
  buildDictionarySuggestionsMessages,
  DictionarySuggestionsRequestSchema,
  getDictionarySuggestionsJsonSchema,
  getDictionarySuggestionsMaxTokens,
  parseDictionaryDescriptionSuggestion,
  parseDictionaryLabelSuggestions,
  parseDictionaryMeaningMatches,
  stringifyDictionarySuggestionsRequest,
} from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt.ts";
import type {
  DictionarySuggestionColumn,
  DictionarySuggestionsRequest,
} from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt.ts";

const GENDER: DictionarySuggestionColumn = {
  name: "GENDER",
  otherNames: ["sex"],
  kind: "categorical",
  values: ["1", "2", "9"],
};

describe("dictionarySuggestionsPrompt labels and matches", () => {
  it("asks for labels in the locale, with the column's names and codes", () => {
    const [system, user] = buildDictionarySuggestionsMessages({
      task: "labels",
      locale: "es",
      column: GENDER,
    });
    expect(system?.content).toContain("You label the coded values");
    expect(user?.content).toContain("Locale: es");
    expect(user?.content).toContain('"values":["1","2","9"]');
  });

  it("asks which columns record the same thing", () => {
    const [system] = buildDictionarySuggestionsMessages({
      task: "matches",
      locale: "en",
      columns: [GENDER, { ...GENDER, name: "sex_at_birth" }],
    });
    expect(system?.content).toContain("record the same thing");
  });

  it("reads labels from a reply wrapped in prose, keeping only the list's values", () => {
    const reply = `Here you go:
{"labels":[{"value":1,"label":" Male ","isMissing":false},{"value":"7","label":"Other","isMissing":false},{"value":"2","label":"","isMissing":false}],"description":"Sex recorded at intake."}`;
    expect(parseDictionaryLabelSuggestions(reply, ["1", "2", "9"])).toEqual({
      labels: [{ value: "1", label: "Male", isMissing: false }],
      description: "Sex recorded at intake.",
    });
  });

  it("returns nothing for a reply without JSON", () => {
    expect(
      parseDictionaryLabelSuggestions("I am not sure.", ["1"]),
    ).toBeUndefined();
    expect(
      parseDictionaryMeaningMatches("No matches.", ["a", "b"]),
    ).toBeUndefined();
  });

  it("keeps matches between two different entries it was asked about", () => {
    const reply = JSON.stringify({
      matches: [
        { name: "mmr_status", sameAs: "vax_status" },
        { name: "dob", sameAs: "vax_status" },
        { name: "vax_status", sameAs: "vax_status" },
      ],
    });
    expect(
      parseDictionaryMeaningMatches(reply, ["vax_status", "mmr_status"]),
    ).toEqual([{ name: "mmr_status", sameAs: "vax_status" }]);
  });

  it("writes the text a consent covers in one key order, whatever order it arrived in", () => {
    const shuffled: DictionarySuggestionsRequest = {
      locale: "en",
      column: {
        values: ["1"],
        kind: "categorical",
        otherNames: [],
        name: "GENDER",
      },
      task: "labels",
    };
    expect(stringifyDictionarySuggestionsRequest(shuffled)).toBe(
      '{"task":"labels","locale":"en","column":{"name":"GENDER","otherNames":[],"kind":"categorical","values":["1"]}}',
    );
  });

  it("returns a label under the stored spelling of a code the reply wrote differently", () => {
    const reply = JSON.stringify({
      labels: [
        { value: "1", label: "Grade one", isMissing: false },
        { value: "02", label: "Grade two", isMissing: false },
      ],
      description: "",
    });
    expect(parseDictionaryLabelSuggestions(reply, ["01", "2"])?.labels).toEqual(
      [
        { value: "01", label: "Grade one", isMissing: false },
        { value: "2", label: "Grade two", isMissing: false },
      ],
    );
  });

  it("keeps the first label when a reply labels one code twice", () => {
    const reply = JSON.stringify({
      labels: [
        { value: "Y", label: "Yes", isMissing: false },
        { value: "y", label: "Yep", isMissing: false },
        { value: "Y", label: "Yes again", isMissing: false },
      ],
      description: "",
    });
    expect(parseDictionaryLabelSuggestions(reply, ["Y", "N"])?.labels).toEqual([
      { value: "Y", label: "Yes", isMissing: false },
    ]);
  });
});

describe("dictionarySuggestionsPrompt describe task", () => {
  const NOTES: DictionarySuggestionColumn = {
    name: "clinic_notes",
    otherNames: [],
    kind: "text",
    values: [],
  };
  const DESCRIBE: DictionarySuggestionsRequest = {
    task: "describe",
    locale: "es",
    column: NOTES,
    datasetNames: ["Kings line list"],
    description: "Free text the nurse wrote at intake",
  };

  it("puts the existing description in the prompt so the model builds on it", () => {
    const [system, user] = buildDictionarySuggestionsMessages(DESCRIBE);
    expect(system?.content).toContain("describe one column");
    expect(system?.content).toContain("existing description");
    expect(user?.content).toContain("Locale: es");
    expect(user?.content).toContain("Free text the nurse wrote at intake");
    expect(user?.content).toContain("clinic_notes");
    expect(user?.content).toContain("Kings line list");
  });

  it("sends an empty existing description when the box is empty", () => {
    const [, user] = buildDictionarySuggestionsMessages({
      ...DESCRIBE,
      description: "",
    });
    expect(user?.content).toContain('"description":""');
  });

  it("writes the text a consent covers in one key order", () => {
    expect(stringifyDictionarySuggestionsRequest(DESCRIBE)).toBe(
      '{"task":"describe","locale":"es","column":{"name":"clinic_notes","otherNames":[],"kind":"text","values":[]},"datasetNames":["Kings line list"],"description":"Free text the nurse wrote at intake"}',
    );
  });

  it("accepts a described column of any kind that sends no values", () => {
    expect(
      DictionarySuggestionsRequestSchema.safeParse(DESCRIBE).success,
    ).toBe(true);
  });

  it("refuses the values of a described column that is not coded", () => {
    const parsed = DictionarySuggestionsRequestSchema.safeParse({
      ...DESCRIBE,
      column: { ...NOTES, values: ["secret"] },
    });
    expect(parsed.success).toBe(false);
  });

  it("refuses an existing description over the cap", () => {
    const parsed = DictionarySuggestionsRequestSchema.safeParse({
      ...DESCRIBE,
      description: "d".repeat(2001),
    });
    expect(parsed.success).toBe(false);
  });

  it("constrains the reply to a description and gives it a small budget", () => {
    expect(getDictionarySuggestionsJsonSchema("describe")).toMatchObject({
      required: ["description"],
    });
    expect(getDictionarySuggestionsMaxTokens(DESCRIBE)).toBe(300);
  });

  it("reads a description from a reply wrapped in prose, cut to the cap", () => {
    const reply = `Sure: {"description":"  Nurse notes at intake. ${"x".repeat(400)}"}`;
    const description = parseDictionaryDescriptionSuggestion(reply);
    expect(description?.startsWith("Nurse notes at intake.")).toBe(true);
    expect(description).toHaveLength(300);
  });

  it("returns nothing for a reply without JSON or with a blank description", () => {
    expect(parseDictionaryDescriptionSuggestion("No idea.")).toBeUndefined();
    expect(
      parseDictionaryDescriptionSuggestion('{"description":"  "}'),
    ).toBeUndefined();
  });
});
