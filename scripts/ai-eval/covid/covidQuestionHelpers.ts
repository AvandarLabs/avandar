import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { ResultChecks } from "../grading/ResultChecks";
import { MatcherText } from "../grading/ResultMatchers";
import { US_STATE_NAMES } from "./covidTruthSql";
import { COVID_DATASETS } from "./covidWorkspace";
import type { GradeContext } from "../EvalQuestion";
import type { TruthRowSpec } from "../grading/ResultChecks";
import type { Verdict } from "../grading/ResultMatchers";

const ALIASES = SqlTableAlias.fromDatasets(COVID_DATASETS);

/** The table alias the app gives a COVID dataset, by its file name. */
export function aliasOf(fileName: string): string {
  const dataset = COVID_DATASETS.find((candidate) => {
    return candidate.fileName === fileName;
  });
  const alias = ALIASES.find((candidate) => {
    return candidate.name === dataset?.name;
  });
  if (!alias) {
    throw new Error(`No table alias for ${fileName}`);
  }
  return alias.alias;
}

/** Us deaths available to covid callers. */
export const US_DEATHS = aliasOf("long-us-deaths.csv");
/** Us cases available to covid callers. */
export const US_CASES = aliasOf("long-us-confirmed-cases.csv");

/** The COVID dataset with this file name, as the page context names it. */
export function datasetOf(fileName: string): { id: string; name: string } {
  const dataset = COVID_DATASETS.find((candidate) => {
    return candidate.fileName === fileName;
  });
  if (!dataset) {
    throw new Error(`No COVID dataset named ${fileName}`);
  }
  return { id: dataset.id, name: dataset.name };
}

/** Page SQL as the app stores it: written with aliases, then resolved. */
export function toStoredSql(sql: string): string {
  return SqlTableAlias.applyToSql(sql, ALIASES);
}

/** Monthly in2022 available to covid callers. */
export function monthlyIn2022(
  table: string,
  measure: string,
  label: string,
): string {
  return toStoredSql(
    `SELECT date_trunc('month', "date") AS "month", SUM("${measure}") AS "${label}" FROM "${table}" WHERE year("date") = 2022 GROUP BY 1 ORDER BY 1`,
  );
}

/** Shared cases tile configuration. */
export const CASES_TILE = {
  /** Title exposed by `CASES_TILE`. */
  title: "Monthly US cases in 2022",
  /** Chart type exposed by `CASES_TILE`. */
  chartType: "bar",
  /** SQL exposed by `CASES_TILE`. */
  sql: monthlyIn2022(US_CASES, "daily_new_cases", "cases"),
};
/** Shared deaths tile configuration. */
export const DEATHS_TILE = {
  /** Title exposed by `DEATHS_TILE`. */
  title: "Monthly US deaths in 2022",
  /** Chart type exposed by `DEATHS_TILE`. */
  chartType: "line",
  /** SQL exposed by `DEATHS_TILE`. */
  sql: monthlyIn2022(US_DEATHS, "daily_new_deaths", "deaths"),
};

/** Kings County, New York (Brooklyn), in the us deaths data. */
export const KINGS_COUNTY_2022 = `"Admin2" = 'Kings' AND "Province_State" = 'New York' AND year("date") = 2022`;

/** The first cell of a truth result as a number, or NaN when absent. */
export function firstScalar(context: GradeContext, name: string): number {
  return MatcherText.toNumber(context.truth[name]?.rows[0]?.[0]) ?? Number.NaN;
}

/** A weekly series: about `weekCount` rows adding up to the period total. */
export function weeklyTotal(context: GradeContext, weekCount: number): Verdict {
  const rowCount = context.result.rows.length;
  if (Math.abs(rowCount - weekCount) > 2) {
    return {
      pass: false,
      detail: `expected about ${weekCount} weekly rows, got ${rowCount}`,
    };
  }
  return ResultChecks.hasColumnSum(
    context.result,
    firstScalar(context, "total"),
    {
      tolerance: 0.05,
    },
  );
}

/** A total, shown either as one number or as rows that add up to it. */
export function totalOrSum(context: GradeContext): Verdict {
  const total = firstScalar(context, "total");
  return ResultChecks.anyOf([
    () => {
      return ResultChecks.hasValue(context.result, total);
    },
    () => {
      return ResultChecks.hasColumnSum(context.result, total, {
        tolerance: 0.001,
      });
    },
  ]);
}

/** Monthly time-series row matcher requiring every month to match. */
export const MONTH_SERIES: TruthRowSpec = {
  keys: ["month"],
  values: ["value"],
  mode: "all",
};

/** Monthly time-series matcher tolerating up to 5% missing months. */
export const NEARLY_ALL_MONTHS: TruthRowSpec = {
  ...MONTH_SERIES,
  minShare: 0.95,
};

/** Prefix matcher for top-ranked name/value queries. */
export const TOP_ONE: TruthRowSpec = {
  keys: ["name"],
  values: ["value"],
  mode: "prefix",
  prefixLength: 1,
};

/** Quoted US state column identifier in the COVID datasets. */
export const US_STATE = `"Province_State"`;

/** Quoted SQL IN-list of the 50 US states plus DC. */
export const STATES_AND_DC_SQL = [...US_STATE_NAMES, "District of Columbia"]
  .map((name) => {
    return `'${name}'`;
  })
  .join(", ");

/** Quoted country column identifier in the global COVID datasets. */
export const COUNTRY = `"Country/Region"`;

/** The five counties that compose New York City. */
export const NYC_COUNTIES = [
  "New York",
  "Kings",
  "Queens",
  "Bronx",
  "Richmond",
];

/** SQL WHERE clause matching all five New York City counties. */
export const NYC_WHERE = `"Province_State" = 'New York' AND "Admin2" IN ('New York', 'Kings', 'Queens', 'Bronx', 'Richmond')`;

/** Reads the first scalar number from a named ground-truth query. */
export function readTruthScalar(
  options: Readonly<{ context: GradeContext; name: string }>,
): number {
  return firstScalar(options.context, options.name);
}

/** Lazy verdict matcher comparing result rows to a named truth table. */
export function matchNamedTruthRows(
  options: Readonly<{
    context: GradeContext;
    name: string;
    spec: TruthRowSpec;
  }>,
): () => Verdict {
  const { context, name, spec } = options;
  return () => {
    return ResultChecks.matchTruthRows(
      context.result,
      context.truth[name]!,
      spec,
    );
  };
}

/** Lazy verdict matcher checking for a named truth scalar in the result. */
export function matchNamedTruthValue(
  options: Readonly<{ context: GradeContext; name: string }>,
): () => Verdict {
  const { context, name } = options;
  return () => {
    return ResultChecks.hasValue(context.result, firstScalar(context, name));
  };
}

/** Lazy verdict matcher checking whether a column sums to a truth scalar. */
export function matchNamedTruthSum(
  options: Readonly<{
    context: GradeContext;
    name: string;
    tolerance?: number;
  }>,
): () => Verdict {
  const { context, name, tolerance = 0.001 } = options;
  return () => {
    return ResultChecks.hasColumnSum(
      context.result,
      firstScalar(context, name),
      { tolerance },
    );
  };
}

/** A total, shown either as one number or as rows that add up to it. */
export function gradeTotalOrSum(
  options: Readonly<{ context: GradeContext; name: string }>,
): Verdict {
  return ResultChecks.anyOf([
    matchNamedTruthValue(options),
    matchNamedTruthSum(options),
  ]);
}

/** A weekly series: about `weekCount` rows adding up to the period's total. */
export function gradeWeeklyTotal(
  options: Readonly<{
    context: GradeContext;
    name: string;
    weekCount: number;
  }>,
): Verdict {
  const { context, name, weekCount } = options;
  const rowCount = context.result.rows.length;
  if (Math.abs(rowCount - weekCount) > 2) {
    return {
      pass: false,
      detail: `expected about ${weekCount} weekly rows, got ${rowCount}`,
    };
  }
  return ResultChecks.hasColumnSum(context.result, firstScalar(context, name), {
    tolerance: 0.05,
  });
}
