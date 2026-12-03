import { ResultChecks } from "../grading/ResultChecks";
import {
  COUNTRY,
  gradeTotalOrSum,
  gradeWeeklyTotal,
  matchNamedTruthRows,
  matchNamedTruthSum,
  matchNamedTruthValue,
  MONTH_SERIES,
  NEARLY_ALL_MONTHS,
  NYC_COUNTIES,
  NYC_WHERE,
  US_STATE,
} from "./covidQuestionHelpers";
import { CovidTruthSql as Sql } from "./covidTruthSql";
import type { EvalQuestion, GradeContext } from "../EvalQuestion";
import type { TruthRowSpec } from "../grading/ResultChecks";
import type { Verdict } from "../grading/ResultMatchers";

/** Overview of a state: monthly deaths or cases, or the totals. */
function _gradeStateOverview(context: GradeContext): Verdict {
  return ResultChecks.anyOf([
    matchNamedTruthRows({ context, name: "deaths", spec: NEARLY_ALL_MONTHS }),
    matchNamedTruthRows({ context, name: "cases", spec: NEARLY_ALL_MONTHS }),
    matchNamedTruthValue({ context, name: "totalDeaths" }),
    matchNamedTruthValue({ context, name: "totalCases" }),
  ]);
}

function _stateOverviewTruth(state: string): Record<string, string> {
  const where = `${US_STATE} = '${state}'`;
  return {
    deaths: Sql.monthly("us_deaths", where),
    cases: Sql.monthly("us_cases", where),
    totalDeaths: Sql.total("us_deaths", where),
    totalCases: Sql.total("us_cases", where),
  };
}

/** Questions a non-technical user might ask, typos and all. */
export const NON_TECHNICAL_QUESTIONS: readonly EvalQuestion[] = [
  {
    id: "N01",
    category: "non_technical",
    prompt: "how bad was covid in florida",
    clarification: "not_needed",
    truth: _stateOverviewTruth("Florida"),
    grade: _gradeStateOverview,
  },
  {
    id: "N02",
    category: "non_technical",
    prompt: "when was covid the worst?",
    clarification: "allowed",
    user: { choose: /\bUS\b|U\.S\.|united states/i, say: "the US" },
    truth: {
      usDeaths: Sql.monthly("us_deaths"),
      usCases: Sql.monthly("us_cases"),
      globalDeaths: Sql.monthly("global_deaths"),
      peakUsDeaths: Sql.monthly("us_deaths").replace(
        "ORDER BY 1",
        "ORDER BY 2 DESC LIMIT 1",
      ),
      peakUsCases: Sql.monthly("us_cases").replace(
        "ORDER BY 1",
        "ORDER BY 2 DESC LIMIT 1",
      ),
      peakGlobalDeaths: Sql.monthly("global_deaths").replace(
        "ORDER BY 1",
        "ORDER BY 2 DESC LIMIT 1",
      ),
      peakDays: [
        Sql.daily("us_deaths").replace("ORDER BY 1", "ORDER BY 2 DESC LIMIT 1"),
        Sql.daily("us_cases").replace("ORDER BY 1", "ORDER BY 2 DESC LIMIT 1"),
        Sql.daily("global_deaths").replace(
          "ORDER BY 1",
          "ORDER BY 2 DESC LIMIT 1",
        ),
      ]
        .map((sql) => {
          return `(${sql})`;
        })
        .join(" UNION ALL "),
    },
    grade: (context) => {
      const peak: TruthRowSpec = {
        ...MONTH_SERIES,
        mode: "prefix",
        prefixLength: 1,
      };
      return ResultChecks.anyOf([
        matchNamedTruthRows({
          context,
          name: "peakDays",
          spec: { keys: ["day"], values: ["value"], mode: "subset" },
        }),
        matchNamedTruthRows({
          context,
          name: "usDeaths",
          spec: NEARLY_ALL_MONTHS,
        }),
        matchNamedTruthRows({
          context,
          name: "usCases",
          spec: NEARLY_ALL_MONTHS,
        }),
        matchNamedTruthRows({
          context,
          name: "globalDeaths",
          spec: NEARLY_ALL_MONTHS,
        }),
        matchNamedTruthRows({ context, name: "peakUsDeaths", spec: peak }),
        matchNamedTruthRows({ context, name: "peakUsCases", spec: peak }),
        matchNamedTruthRows({ context, name: "peakGlobalDeaths", spec: peak }),
      ]);
    },
  },
  {
    id: "N03",
    category: "non_technical",
    prompt: "how many people died from covid",
    clarification: "allowed",
    user: { choose: /world|global|all countries/i, say: "worldwide" },
    truth: { world: Sql.total("global_deaths"), us: Sql.total("us_deaths") },
    grade: (context) => {
      return ResultChecks.anyOf([
        matchNamedTruthValue({ context, name: "world" }),
        matchNamedTruthValue({ context, name: "us" }),
      ]);
    },
  },
  {
    id: "N04",
    category: "non_technical",
    prompt: "which country did best with covid",
    clarification: "expected",
    user: { choose: /fewest|lowest|least/i, say: "fewest total deaths" },
    truth: {
      fewest: `SELECT MIN(value) AS value FROM (${Sql.ranked("global_deaths", COUNTRY)})`,
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "fewest",
        spec: { keys: [], values: ["value"], mode: "prefix", prefixLength: 1 },
      })();
    },
  },
  {
    id: "N05",
    category: "non_technical",
    prompt: "covid deaths last year",
    clarification: "allowed",
    user: { choose: /\bUS\b|U\.S\.|united states/i, say: "the US" },
    truth: {
      us: Sql.total("us_deaths", `year("date") = 2022`),
      world: Sql.total("global_deaths", `year("date") = 2022`),
    },
    grade: (context) => {
      return ResultChecks.anyOf([
        matchNamedTruthValue({ context, name: "us" }),
        matchNamedTruthSum({ context, name: "us" }),
        matchNamedTruthValue({ context, name: "world" }),
        matchNamedTruthSum({ context, name: "world" }),
      ]);
    },
  },
  {
    id: "N06",
    category: "non_technical",
    prompt: "show me deaths in georgia",
    clarification: "expected",
    user: { choose: /state/i, say: "the US state" },
    truth: {
      total: Sql.total("us_deaths", `${US_STATE} = 'Georgia'`),
      monthly: Sql.monthly("us_deaths", `${US_STATE} = 'Georgia'`),
    },
    grade: (context) => {
      return ResultChecks.anyOf([
        matchNamedTruthValue({ context, name: "total" }),
        matchNamedTruthSum({ context, name: "total" }),
        matchNamedTruthRows({
          context,
          name: "monthly",
          spec: NEARLY_ALL_MONTHS,
        }),
      ]);
    },
  },
  {
    id: "N07",
    category: "non_technical",
    prompt: "how many ppl got covid in NY",
    clarification: "not_needed",
    user: { pick: ["New York"] },
    truth: { total: Sql.total("us_cases", `${US_STATE} = 'New York'`) },
    grade: (context) => {
      return gradeTotalOrSum({ context, name: "total" });
    },
  },
  {
    id: "N08",
    category: "non_technical",
    prompt: "covid deths in califronia 2021",
    clarification: "not_needed",
    user: { pick: ["California"] },
    truth: {
      total: Sql.total(
        "us_deaths",
        `${US_STATE} = 'California' AND year("date") = 2021`,
      ),
    },
    grade: (context) => {
      return gradeTotalOrSum({ context, name: "total" });
    },
  },
  {
    id: "N09",
    category: "non_technical",
    prompt: "is covid getting better or worse?",
    clarification: "allowed",
    user: { choose: /\bUS\b|U\.S\.|united states/i, say: "the US" },
    truth: {
      usDeaths: Sql.monthly("us_deaths"),
      usCases: Sql.monthly("us_cases"),
      globalDeaths: Sql.monthly("global_deaths"),
      usDeathsWeekly: Sql.weekly("us_deaths"),
      usCasesWeekly: Sql.weekly("us_cases"),
      globalDeathsWeekly: Sql.weekly("global_deaths"),
    },
    grade: (context) => {
      const recentMonths: TruthRowSpec = { ...MONTH_SERIES, mode: "subset" };
      const recentWeeks: TruthRowSpec = {
        keys: ["week"],
        values: ["value"],
        mode: "subset",
      };
      return ResultChecks.anyOf([
        matchNamedTruthRows({ context, name: "usDeaths", spec: recentMonths }),
        matchNamedTruthRows({ context, name: "usCases", spec: recentMonths }),
        matchNamedTruthRows({
          context,
          name: "globalDeaths",
          spec: recentMonths,
        }),
        matchNamedTruthRows({
          context,
          name: "usDeathsWeekly",
          spec: recentWeeks,
        }),
        matchNamedTruthRows({
          context,
          name: "usCasesWeekly",
          spec: recentWeeks,
        }),
        matchNamedTruthRows({
          context,
          name: "globalDeathsWeekly",
          spec: recentWeeks,
        }),
      ]);
    },
  },
  {
    id: "N10",
    category: "non_technical",
    prompt: "make me a chart of us deaths over time",
    clarification: "not_needed",
    expectsChart: true,
    truth: {
      monthly: Sql.monthly("us_deaths"),
      weekly: Sql.weekly("us_deaths"),
      daily: Sql.daily("us_deaths"),
    },
    grade: (context) => {
      return ResultChecks.anyOf([
        matchNamedTruthRows({
          context,
          name: "monthly",
          spec: NEARLY_ALL_MONTHS,
        }),
        matchNamedTruthRows({
          context,
          name: "weekly",
          spec: {
            keys: ["week"],
            values: ["value"],
            mode: "all",
            minShare: 0.95,
          },
        }),
        matchNamedTruthRows({
          context,
          name: "daily",
          spec: {
            keys: ["day"],
            values: ["value"],
            mode: "all",
            minShare: 0.95,
          },
        }),
      ]);
    },
  },
  {
    id: "N11",
    category: "non_technical",
    prompt: "show me covid in new york city",
    clarification: "allowed",
    user: {
      choose: /all five|five boroughs|all 5|all boroughs|whole city/i,
      say: "all five boroughs",
      pick: NYC_COUNTIES,
    },
    truth: {
      deaths: Sql.monthly("us_deaths", NYC_WHERE),
      cases: Sql.monthly("us_cases", NYC_WHERE),
      countyDeaths: Sql.ranked("us_deaths", `"Admin2"`, { where: NYC_WHERE }),
      countyCases: Sql.ranked("us_cases", `"Admin2"`, { where: NYC_WHERE }),
      totalDeaths: Sql.total("us_deaths", NYC_WHERE),
      totalCases: Sql.total("us_cases", NYC_WHERE),
    },
    grade: (context) => {
      const counties: TruthRowSpec = {
        keys: ["name"],
        values: ["value"],
        mode: "all",
      };
      return ResultChecks.anyOf([
        matchNamedTruthRows({
          context,
          name: "deaths",
          spec: NEARLY_ALL_MONTHS,
        }),
        matchNamedTruthRows({
          context,
          name: "cases",
          spec: NEARLY_ALL_MONTHS,
        }),
        matchNamedTruthRows({ context, name: "countyDeaths", spec: counties }),
        matchNamedTruthRows({ context, name: "countyCases", spec: counties }),
        matchNamedTruthValue({ context, name: "totalDeaths" }),
        matchNamedTruthValue({ context, name: "totalCases" }),
      ]);
    },
  },
  {
    id: "N12",
    category: "non_technical",
    prompt: "what about texas?",
    followsId: "N01",
    clarification: "not_needed",
    truth: _stateOverviewTruth("Texas"),
    grade: _gradeStateOverview,
  },
];

const TEXAS_2022 = `${US_STATE} = 'Texas' AND year("date") = 2022`;

/** Follow-ups that must carry the place, period, and grain forward. */
export const FOLLOW_UP_QUESTIONS: readonly EvalQuestion[] = [
  {
    id: "F01",
    category: "follow_up",
    prompt: "now do the same for Texas",
    followsId: "B02",
    clarification: "not_needed",
    truth: { monthly: Sql.monthly("us_cases", TEXAS_2022) },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "monthly",
        spec: { ...MONTH_SERIES, exactRows: true },
      })();
    },
  },
  {
    id: "F02",
    category: "follow_up",
    prompt: "make it weekly instead",
    followsId: "F01",
    clarification: "not_needed",
    truth: { total: Sql.total("us_cases", TEXAS_2022) },
    grade: (context) => {
      return gradeWeeklyTotal({ context, name: "total", weekCount: 52 });
    },
  },
  {
    id: "F03",
    category: "follow_up",
    prompt: "only show the first half of the year",
    followsId: "F02",
    clarification: "not_needed",
    truth: {
      total: Sql.total("us_cases", `${TEXAS_2022} AND month("date") <= 6`),
    },
    grade: (context) => {
      return gradeWeeklyTotal({ context, name: "total", weekCount: 26 });
    },
  },
];
