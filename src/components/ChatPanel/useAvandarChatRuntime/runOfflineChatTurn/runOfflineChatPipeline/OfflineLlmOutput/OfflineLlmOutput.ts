import type { OfflineAnalyzeResult } from "$/types/offlineChat.types";

type RawAnalyzeJson = {
  summary?: unknown;
  proceed?: unknown;
  tableName?: unknown;
  clarifyQuestion?: unknown;
  clarifyOptions?: unknown;
};

function _parseTrimmedString(value: unknown): string | undefined {
  return typeof value === "string" ? value.trim() : undefined;
}

function _parseClarifyOptions(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const options = value
    .filter((option): option is string => {
      return typeof option === "string";
    })
    .slice(0, 6);
  return options.length >= 2 ? options : undefined;
}

function _parseAnalyzeJson(raw: string): OfflineAnalyzeResult | undefined {
  const trimmed = raw.trim();
  const jsonStart = trimmed.indexOf("{");
  const jsonEnd = trimmed.lastIndexOf("}");
  if (jsonStart < 0 || jsonEnd <= jsonStart) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(
      trimmed.slice(jsonStart, jsonEnd + 1),
    ) as RawAnalyzeJson;
    if (typeof parsed.summary !== "string") {
      return undefined;
    }
    const tableName = _parseTrimmedString(parsed.tableName);
    const clarifyQuestion = _parseTrimmedString(parsed.clarifyQuestion);
    const clarifyOptions = _parseClarifyOptions(parsed.clarifyOptions);
    return {
      summary: parsed.summary.trim(),
      proceed: parsed.proceed === true,
      ...(tableName ? { tableName } : {}),
      ...(clarifyQuestion ? { clarifyQuestion } : {}),
      ...(clarifyOptions ? { clarifyOptions } : {}),
    };
  } catch {
    return undefined;
  }
}

function _extractSql(raw: string): string | undefined {
  const fenceMatch = /```(?:sql)?\s*([\s\S]*?)```/i.exec(raw);
  if (fenceMatch?.[1]) {
    return fenceMatch[1].trim();
  }
  const selectMatch = /(SELECT[\s\S]+)/i.exec(raw);
  if (selectMatch?.[1]) {
    return selectMatch[1].trim();
  }
  return undefined;
}

function _stripSqlFence(raw: string): string {
  return raw.replace(/```(?:sql)?[\s\S]*?```/gi, "").trim();
}

/** Parsers and normalizers for text returned by an offline model. */
export const OfflineLlmOutput = {
  /** Parses analyze JSON. */
  parseAnalyzeJson: _parseAnalyzeJson,
  /** Extracts SQL. */
  extractSql: _extractSql,
  /** Strip SQL fence exposed by `OfflineLlmOutput`. */
  stripSqlFence: _stripSqlFence,
};
