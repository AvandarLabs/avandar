import {
  gradeWeeklyTotal,
  matchNamedTruthRows,
  MONTH_SERIES,
  US_STATE,
} from "../covidQuestionHelpers";
import { CovidTruthSql as Sql } from "../covidTruthSql";
import type { EvalQuestion } from "../../EvalQuestion";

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
