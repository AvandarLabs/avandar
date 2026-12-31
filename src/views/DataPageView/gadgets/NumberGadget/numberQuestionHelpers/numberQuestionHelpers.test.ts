import { expect, it } from "vitest";
import {
  applyNumberQuestion,
  numberSuggestions,
} from "./numberQuestionHelpers";

it("suggests ungrouped count, total, and average questions", () => {
  const suggestions = numberSuggestions("data", [
    { name: "cases", dataType: "bigint" },
    { name: "county", dataType: "varchar" },
  ]);
  expect(
    suggestions.map((question) => {
      return question.show.type;
    }),
  ).toEqual(["rows", "sum", "avg"]);
  expect(
    suggestions.every((question) => {
      return !question.by;
    }),
  ).toBe(true);
  const result = applyNumberQuestion(
    { query: { sql: "" }, unit: "cases" },
    suggestions[1]!,
  );
  expect(result).toMatchObject({
    unit: "cases",
    valueColumn: "cases",
    query: {
      form: suggestions[1],
      sql: 'SELECT sum("cases") AS "cases" FROM "data"',
    },
  });
});
