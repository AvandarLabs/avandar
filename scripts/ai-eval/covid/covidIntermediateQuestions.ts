import { ResultChecks } from "../grading/ResultChecks";
import { MatcherText } from "../grading/ResultMatchers";
import {
  COUNTRY,
  matchNamedTruthRows,
  readTruthScalar,
  TOP_ONE,
  US_STATE,
} from "./covidQuestionHelpers";
import { CovidTruthSql as Sql } from "./covidTruthSql";
import type { EvalQuestion, GradeContext } from "../EvalQuestion";
import type { Verdict } from "../grading/ResultMatchers";

/** Sums the result's numbers in rows or columns that name a place. */
function _sumForPlace({
  context,
  aliases,
}: {
  context: GradeContext;
  aliases: readonly string[];
}): number[] {
  const { result } = context;
  const isPlace = (text: string): boolean => {
    const tokens = MatcherText.normalize(text).split(/[^a-z0-9]+/);
    return aliases.some((alias) => {
      return alias.includes(" ")
        ? MatcherText.normalize(text).includes(alias)
        : tokens.includes(alias);
    });
  };
  const placeRows = result.rows.filter((row) => {
    return row.some((cell) => {
      return typeof cell === "string" && isPlace(cell);
    });
  });
  return result.columns.map((column, columnIndex) => {
    const rows = isPlace(column.name) ? result.rows : placeRows;
    return rows.reduce((sum, row) => {
      return sum + (MatcherText.toNumber(row[columnIndex]) ?? 0);
    }, 0);
  });
}

function _gradeUsVsUk(context: GradeContext): Verdict {
  const usSums = _sumForPlace({
    context,
    aliases: ["us", "usa", "united states"],
  });
  const ukSums = _sumForPlace({ context, aliases: ["uk", "united kingdom"] });
  const isUsFound = usSums.some((sum) => {
    return MatcherText.isClose(
      sum,
      readTruthScalar({ context, name: "us" }),
      0.03,
    );
  });
  const isUkFound = ukSums.some((sum) => {
    return (
      MatcherText.isClose(
        sum,
        readTruthScalar({ context, name: "ukAll" }),
        0.03,
      ) ||
      MatcherText.isClose(
        sum,
        readTruthScalar({ context, name: "ukMain" }),
        0.03,
      )
    );
  });
  return {
    pass: isUsFound && isUkFound && context.result.rows.length >= 50,
    detail: `US total ${isUsFound ? "found" : "missing"}, UK total ${isUkFound ? "found" : "missing"}, ${context.result.rows.length} rows`,
  };
}

/** Intermediate questions: comparisons, windows, shares, and rankings. */
export const INTERMEDIATE_QUESTIONS: readonly EvalQuestion[] = [
  {
    id: "I01",
    category: "intermediate",
    prompt: "Which county had the most covid deaths?",
    clarification: "not_needed",
    truth: {
      top: `SELECT "Admin2" AS name, SUM(daily_new_deaths) AS value FROM us_deaths GROUP BY "Admin2", "Province_State" ORDER BY 2 DESC LIMIT 1`,
    },
    grade: (context) => {
      return matchNamedTruthRows({ context, name: "top", spec: TOP_ONE })();
    },
  },
  {
    id: "I02",
    category: "intermediate",
    prompt: "Compare monthly covid deaths in California and Texas in 2021",
    clarification: "not_needed",
    truth: {
      both: `SELECT "Province_State" AS state, strftime("date", '%Y-%m') AS month, SUM(daily_new_deaths) AS value FROM us_deaths WHERE "Province_State" IN ('California', 'Texas') AND year("date") = 2021 GROUP BY 1, 2 ORDER BY 1, 2`,
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "both",
        spec: { keys: ["state", "month"], values: ["value"], mode: "all" },
      })();
    },
  },
  {
    id: "I03",
    category: "intermediate",
    prompt: "What was the deadliest month for covid in the US?",
    clarification: "not_needed",
    truth: {
      top: `${Sql.monthly("us_deaths")} `.replace(
        "ORDER BY 1",
        "ORDER BY 2 DESC LIMIT 1",
      ),
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "top",
        spec: {
          keys: ["month"],
          values: ["value"],
          mode: "prefix",
          prefixLength: 1,
        },
      })();
    },
  },
  {
    id: "I04",
    category: "intermediate",
    prompt: "Show the 7-day rolling average of new US cases in 2022",
    clarification: "not_needed",
    truth: {
      rolling: `WITH daily AS (SELECT "date", SUM(daily_new_cases) AS cases FROM us_cases GROUP BY 1),
rolled AS (SELECT "date", AVG(cases) OVER (ORDER BY "date" ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) AS value FROM daily)
SELECT strftime("date", '%Y-%m-%d') AS day, value FROM rolled WHERE year("date") = 2022 ORDER BY 1`,
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "rolling",
        spec: {
          keys: ["day"],
          values: ["value"],
          mode: "all",
          minShare: 0.99,
        },
      })();
    },
  },
  {
    id: "I05",
    category: "intermediate",
    prompt: "Which day had the most new covid cases in the US?",
    clarification: "not_needed",
    truth: {
      top: Sql.daily("us_cases").replace(
        "ORDER BY 1",
        "ORDER BY 2 DESC LIMIT 1",
      ),
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "top",
        spec: {
          keys: ["day"],
          values: ["value"],
          mode: "prefix",
          prefixLength: 1,
        },
      })();
    },
  },
  {
    id: "I06",
    category: "intermediate",
    prompt: "Top 10 counties in Florida by covid cases",
    clarification: "not_needed",
    truth: {
      top: Sql.ranked("us_cases", `"Admin2"`, {
        where: `${US_STATE} = 'Florida'`,
        limit: 10,
      }),
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "top",
        spec: { ...TOP_ONE, prefixLength: 10 },
      })();
    },
  },
  {
    id: "I07",
    category: "intermediate",
    prompt: "Weekly covid deaths in the US vs the UK in 2021",
    clarification: "not_needed",
    user: { pick: ["United Kingdom"] },
    truth: {
      us: Sql.total("us_deaths", `year("date") = 2021`),
      ukAll: Sql.total(
        "global_deaths",
        `${COUNTRY} = 'United Kingdom' AND year("date") = 2021`,
      ),
      ukMain: Sql.total(
        "global_deaths",
        `${COUNTRY} = 'United Kingdom' AND "Province/State" IS NULL AND year("date") = 2021`,
      ),
    },
    grade: _gradeUsVsUk,
  },
  {
    id: "I08",
    category: "intermediate",
    prompt: "What share of global covid deaths happened in the US?",
    clarification: "not_needed",
    truth: {
      share: `SELECT SUM(daily_new_deaths) FILTER (WHERE ${COUNTRY} = 'US') / SUM(daily_new_deaths) AS value FROM global_deaths`,
    },
    grade: (context) => {
      return ResultChecks.hasValue(
        context.result,
        readTruthScalar({ context, name: "share" }),
        { scales: [1, 100], tolerance: 0.01 },
      );
    },
  },
  {
    id: "I09",
    category: "intermediate",
    prompt: "Covid deaths by year for Brazil, India and Mexico",
    clarification: "not_needed",
    truth: {
      byYear: `SELECT ${COUNTRY} AS country, year("date") AS year, SUM(daily_new_deaths) AS value FROM global_deaths WHERE ${COUNTRY} IN ('Brazil', 'India', 'Mexico') GROUP BY 1, 2 ORDER BY 1, 2`,
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "byYear",
        spec: { keys: ["country", "year"], values: ["value"], mode: "all" },
      })();
    },
  },
  {
    id: "I10",
    category: "intermediate",
    prompt: "Which countries had the most covid deaths in 2020?",
    clarification: "not_needed",
    truth: {
      top: Sql.ranked("global_deaths", COUNTRY, {
        where: `year("date") = 2020`,
        limit: 3,
      }),
    },
    grade: (context) => {
      return matchNamedTruthRows({
        context,
        name: "top",
        spec: { ...TOP_ONE, prefixLength: 3 },
      })();
    },
  },
];
