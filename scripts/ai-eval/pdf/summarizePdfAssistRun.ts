import type { ExtractedFigure, PdfAssistGrade } from "./gradePdfAssist";
import { prop } from "@avandar/utils";

/** One graded region, as written to `results.jsonl`. */
export type PdfAssistResult = {
  id: string;
  attempt: number;
  grade: PdfAssistGrade;
  modelRows: ExtractedFigure[];
  responseText: string;
  cost: number;
  latencyMs: number;
  error?: string;
};

/** A whole run's totals. */
export type PdfAssistRunSummary = {
  label: string;
  answers: number;
  requiredFound: number;
  requiredTotal: number;
  /** Required figures found, out of all required, rules and model together. */
  recall: number;
  useful: number;
  duplicates: number;
  fair: number;
  spurious: number;
  fabricated: number;
  /** Model rows holding a whole number from 1900 to 2100: likely a year. */
  yearLike: number;
  subjectMisses: number;
  unitErrors: number;
  /** Replies with no readable rows although the region had figures to add. */
  emptyReplies: number;
  errors: number;
  costPerRegion: number;
  latencyMedianMs: number;
};

function _sum({
  results,
  pick,
}: {
  results: readonly PdfAssistResult[];
  pick: (result: PdfAssistResult) => number;
}): number {
  return results.reduce((total, result) => {
    return total + pick(result);
  }, 0);
}

function _median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => {
    return left - right;
  });
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

type NumericGradeKey = keyof PdfAssistGrade;

function _sumGrade({
  results,
  key,
}: {
  results: readonly PdfAssistResult[];
  key: NumericGradeKey;
}): number {
  return _sum({
    results,
    pick: (result) => {
      return result.grade[key];
    },
  });
}

function _countYearLikeRows(results: readonly PdfAssistResult[]): number {
  return _sum({
    results,
    pick: (result) => {
      return result.modelRows.filter((row) => {
        return (
          Number.isInteger(row.value) && row.value >= 1900 && row.value <= 2100
        );
      }).length;
    },
  });
}

/** Adds up a run's graded regions. */
export function summarizePdfAssistRun(
  label: string,
  results: readonly PdfAssistResult[],
): PdfAssistRunSummary {
  const requiredFound = _sumGrade({ results, key: "requiredFound" });
  const requiredTotal = _sumGrade({ results, key: "requiredTotal" });
  return {
    label,
    answers: results.length,
    requiredFound,
    requiredTotal,
    recall: requiredTotal === 0 ? 1 : requiredFound / requiredTotal,
    useful: _sumGrade({ results, key: "useful" }),
    duplicates: _sumGrade({ results, key: "duplicates" }),
    fair: _sumGrade({ results, key: "fair" }),
    spurious: _sumGrade({ results, key: "spurious" }),
    fabricated: _sumGrade({ results, key: "fabricated" }),
    yearLike: _countYearLikeRows(results),
    subjectMisses: _sumGrade({ results, key: "subjectMisses" }),
    unitErrors: _sumGrade({ results, key: "unitErrors" }),
    emptyReplies: results.filter((result) => {
      return (
        result.modelRows.length === 0 &&
        result.grade.requiredFound < result.grade.requiredTotal
      );
    }).length,
    errors: results.filter((result) => {
      return result.error;
    }).length,
    costPerRegion:
      _sum({
        results,
        pick: (result) => {
          return result.cost;
        },
      }) / Math.max(1, results.length),
    latencyMedianMs: _median(
      results.map(prop("latencyMs")),
    ),
  };
}
