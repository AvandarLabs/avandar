import { ResultChecks } from "../grading/ResultChecks";
import {
  COUNTRY,
  matchNamedTruthRows,
  matchNamedTruthValue,
  MONTH_SERIES,
  TOP_ONE,
  US_STATE,
} from "./covidQuestionHelpers";
import { CovidTruthSql as Sql } from "./covidTruthSql";
import type { EvalQuestion } from "../EvalQuestion";

/** Basic questions: an analyst's first pass over the data. */
export const BASIC_QUESTIONS: readonly EvalQuestion[] = [
  {
    id: "B01",
    category: "basic",
    prompt: "Show me monthly covid deaths in the US in 2022",
    clarification: "not_needed",
    truth: {
      us: Sql.monthly("us_deaths", `year("date") = 2022`),
      global: Sql.monthly(
        "global_deaths",
        `${COUNTRY} = 'US' AND year("date") = 2022`,
      ),
    },
    grade: (context) => {
      return ResultChecks.anyOf([
        matchNamedTruthRows({
          context,
          name: "us",
          spec: { ...MONTH_SERIES, exactRows: true },
        }),
        matchNamedTruthRows({
          context,
          name: "global",
          spec: { ...MONTH_SERIES, exactRows: true },
        }),
      ]);
    },
  },
  {
    id: "B02",
    category: "basic",
    prompt: "Show me monthly covid cases in California in 2022",
    clarification: "not_needed",
    truth: {
      monthly: Sql.monthly(
        "us_cases",
        `${US_STATE} = 'California' AND year("date") = 2022`,
      ),
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "monthly",
        spec: { ...MONTH_SERIES, exactRows: true },
      })();
    },
  },
  {
    id: "B03",
    category: "basic",
    prompt: "Which state had the most covid deaths?",
    clarification: "not_needed",
    truth: { top: Sql.ranked("us_deaths", US_STATE, { limit: 1 }) },
    grade: (context) => {
      return matchNamedTruthRows({ context, name: "top", spec: TOP_ONE })();
    },
  },
  {
    id: "B04",
    category: "basic",
    prompt: "Which state had the most covid?",
    clarification: "allowed",
    user: { choose: /death/i, say: "deaths" },
    truth: {
      deaths: Sql.ranked("us_deaths", US_STATE, { limit: 1 }),
      cases: Sql.ranked("us_cases", US_STATE, { limit: 1 }),
    },
    grade: (context) => {
      return ResultChecks.anyOf([
        matchNamedTruthRows({ context, name: "deaths", spec: TOP_ONE }),
        matchNamedTruthRows({ context, name: "cases", spec: TOP_ONE }),
      ]);
    },
  },
  {
    id: "B05",
    category: "basic",
    prompt: "How many people died of covid in the US in total?",
    clarification: "not_needed",
    truth: { total: Sql.total("us_deaths") },
    grade: (context) => {
      return matchNamedTruthValue({ context, name: "total" })();
    },
  },
  {
    id: "B06",
    category: "basic",
    prompt: "Top 10 countries by total covid deaths",
    clarification: "not_needed",
    truth: { top: Sql.ranked("global_deaths", COUNTRY, { limit: 10 }) },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "top",
        spec: { ...TOP_ONE, prefixLength: 10 },
      })();
    },
  },
  {
    id: "B07",
    category: "basic",
    prompt: "What date range does the data cover?",
    clarification: "not_needed",
    truth: {
      range: `SELECT strftime(MIN("date"), '%Y-%m-%d') AS first_day, strftime(MAX("date"), '%Y-%m-%d') AS last_day FROM us_deaths`,
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "range",
        spec: { keys: ["first_day", "last_day"], values: [], mode: "all" },
      })();
    },
  },
  {
    id: "B08",
    category: "basic",
    prompt: "Show daily covid deaths in Texas in January 2021",
    clarification: "not_needed",
    truth: {
      daily: Sql.daily(
        "us_deaths",
        `${US_STATE} = 'Texas' AND strftime("date", '%Y-%m') = '2021-01'`,
      ),
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "daily",
        spec: {
          keys: ["day"],
          values: ["value"],
          mode: "all",
          exactRows: true,
        },
      })();
    },
  },
  {
    id: "B09",
    category: "basic",
    prompt: "Total covid cases in New York in 2021",
    clarification: "not_needed",
    truth: {
      total: Sql.total(
        "us_cases",
        `${US_STATE} = 'New York' AND year("date") = 2021`,
      ),
    },
    grade: (context) => {
      return matchNamedTruthValue({ context, name: "total" })();
    },
  },
  {
    id: "B10",
    category: "basic",
    prompt: "How many covid deaths were there in each year in the US?",
    clarification: "not_needed",
    truth: {
      us: `SELECT year("date") AS year, SUM(daily_new_deaths) AS value FROM us_deaths GROUP BY 1 ORDER BY 1`,
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "us",
        spec: {
          keys: ["year"],
          values: ["value"],
          mode: "all",
          exactRows: true,
        },
      })();
    },
  },
];
