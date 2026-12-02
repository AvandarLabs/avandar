import { ResultChecks } from "../grading/ResultChecks";
import {
  COUNTRY,
  matchNamedTruthRows,
  matchNamedTruthValue,
  MONTH_SERIES,
  STATES_AND_DC_SQL,
} from "./covidQuestionHelpers";
import { CovidTruthSql as Sql, US_STATE_NAMES } from "./covidTruthSql";
import type { EvalQuestion } from "../EvalQuestion";

/** Hard questions: per-capita math, windows per group, cross-dataset checks. */
export const HARD_QUESTIONS: readonly EvalQuestion[] = [
  {
    id: "H01",
    category: "hard",
    prompt: "Covid deaths per 100,000 people by state",
    clarification: "not_needed",
    truth: {
      perPerson: `SELECT * FROM (${Sql.deathsPerPerson()}) WHERE state IN (${STATES_AND_DC_SQL})`,
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "perPerson",
        spec: {
          keys: ["state"],
          values: ["value"],
          mode: "all",
          tolerance: 0.005,
          scales: [100000],
        },
      })();
    },
  },
  {
    id: "H02",
    category: "hard",
    prompt: "Case fatality rate by state",
    clarification: "not_needed",
    truth: {
      rate: `WITH d AS (SELECT "Province_State" AS state, SUM(daily_new_deaths) AS deaths FROM us_deaths GROUP BY 1),
c AS (SELECT "Province_State" AS state, SUM(daily_new_cases) AS cases FROM us_cases GROUP BY 1)
SELECT state, deaths / cases AS value FROM d JOIN c USING (state) WHERE cases > 0 AND state IN (${US_STATE_NAMES.map(
        (name) => {
          return `'${name}'`;
        },
      ).join(", ")}) ORDER BY 1`,
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "rate",
        spec: {
          keys: ["state"],
          values: ["value"],
          mode: "all",
          tolerance: 0.01,
          scales: [1, 100],
        },
      })();
    },
  },
  {
    id: "H03",
    category: "hard",
    prompt: "For each state, which month had the most covid cases?",
    clarification: "not_needed",
    truth: {
      peak: `WITH m AS (SELECT "Province_State" AS state, strftime("date", '%Y-%m') AS month, SUM(daily_new_cases) AS value FROM us_cases GROUP BY 1, 2),
r AS (SELECT *, ROW_NUMBER() OVER (PARTITION BY state ORDER BY value DESC) AS rank FROM m)
SELECT state, month, value FROM r WHERE rank = 1 AND value > 0 ORDER BY state`,
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "peak",
        spec: { keys: ["state", "month"], values: ["value"], mode: "all" },
      })();
    },
  },
  {
    id: "H04",
    category: "hard",
    prompt: "Year-over-year change in covid deaths by state, 2021 vs 2022",
    clarification: "not_needed",
    truth: {
      change: `SELECT "Province_State" AS state,
  SUM(daily_new_deaths) FILTER (WHERE year("date") = 2021) AS deaths_2021,
  SUM(daily_new_deaths) FILTER (WHERE year("date") = 2022) AS deaths_2022,
  SUM(daily_new_deaths) FILTER (WHERE year("date") = 2022) - SUM(daily_new_deaths) FILTER (WHERE year("date") = 2021) AS change
FROM us_deaths WHERE "Province_State" IN (${US_STATE_NAMES.map((name) => {
        return `'${name}'`;
      }).join(", ")}) GROUP BY 1 ORDER BY 1`,
    },
    grade: (context) => {
      return ResultChecks.anyOf([
        matchNamedTruthRows({
          context,
          name: "change",
          spec: {
            keys: ["state"],
            values: ["deaths_2021", "deaths_2022"],
            mode: "all",
          },
        }),
        matchNamedTruthRows({
          context,
          name: "change",
          spec: { keys: ["state"], values: ["change"], mode: "all" },
        }),
      ]);
    },
  },
  {
    id: "H05",
    category: "hard",
    prompt: "Which states had more deaths in 2022 than in 2021?",
    clarification: "not_needed",
    truth: {
      states: `SELECT "Province_State" AS state FROM us_deaths GROUP BY 1
HAVING SUM(daily_new_deaths) FILTER (WHERE year("date") = 2022) > SUM(daily_new_deaths) FILTER (WHERE year("date") = 2021) ORDER BY 1`,
    },
    grade: (context) => {
      const names = context.truth.states!.rows.map((row) => {
        return String(row[0]);
      });
      return ResultChecks.hasKeySet(
        context.result,
        names.filter((name) => {
          return US_STATE_NAMES.includes(name);
        }),
        names.filter((name) => {
          return !US_STATE_NAMES.includes(name);
        }),
      );
    },
  },
  {
    id: "H06",
    category: "hard",
    prompt: "Top 10 states by covid deaths per capita in 2021",
    clarification: "not_needed",
    truth: { perPerson: Sql.deathsPerPerson(`year("date") = 2021`) },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "perPerson",
        spec: {
          keys: ["state"],
          values: ["value"],
          mode: "prefix",
          prefixLength: 10,
          tolerance: 0.005,
          scales: [1, 100, 1000, 10000, 100000, 1000000],
        },
      })();
    },
  },
  {
    id: "H07",
    category: "hard",
    prompt:
      "Does the US total in the global deaths file match the US deaths file?",
    clarification: "not_needed",
    truth: {
      us: Sql.total("us_deaths"),
      global: Sql.total("global_deaths", `${COUNTRY} = 'US'`),
    },
    grade: (context) => {
      const usVerdict = matchNamedTruthValue({ context, name: "us" })();
      const globalVerdict = matchNamedTruthValue({ context, name: "global" })();
      return {
        pass: usVerdict.pass && globalVerdict.pass,
        detail: `US file: ${usVerdict.detail}; global file: ${globalVerdict.detail}`,
      };
    },
  },
  {
    id: "H08",
    category: "hard",
    prompt: "Show counties in New York state with more than 1,000 covid deaths",
    clarification: "not_needed",
    truth: {
      counties: `SELECT "Admin2" AS county FROM us_deaths WHERE "Province_State" = 'New York' GROUP BY 1 HAVING SUM(daily_new_deaths) > 1000 ORDER BY 1`,
    },
    grade: (context) => {
      const names = context.truth.counties!.rows.map((row) => {
        return String(row[0]);
      });
      const isPseudoCounty = (name: string): boolean => {
        return name === "Unassigned" || name.startsWith("Out of");
      };
      return ResultChecks.hasKeySet(
        context.result,
        names.filter((name) => {
          return !isPseudoCounty(name);
        }),
        names.filter(isPseudoCounty),
      );
    },
  },
  {
    id: "H09",
    category: "hard",
    prompt: "Which 5 states had the highest single-day death count, and when?",
    clarification: "not_needed",
    truth: {
      top: `WITH d AS (SELECT "Province_State" AS state, "date", SUM(daily_new_deaths) AS value FROM us_deaths GROUP BY 1, 2),
r AS (SELECT *, ROW_NUMBER() OVER (PARTITION BY state ORDER BY value DESC) AS rank FROM d)
SELECT state, strftime("date", '%Y-%m-%d') AS day, value FROM r WHERE rank = 1 ORDER BY value DESC LIMIT 5`,
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "top",
        spec: {
          keys: ["state", "day"],
          values: ["value"],
          mode: "prefix",
          prefixLength: 5,
        },
      })();
    },
  },
  {
    id: "H10",
    category: "hard",
    prompt: "Cumulative covid deaths in the US by month",
    clarification: "not_needed",
    truth: {
      cumulative: `SELECT month, SUM(value) OVER (ORDER BY month) AS value FROM (${Sql.monthly("us_deaths")}) ORDER BY 1`,
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "cumulative",
        spec: MONTH_SERIES,
      })();
    },
  },
];
