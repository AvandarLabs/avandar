import { escapeRegexLiteral } from "@utils/dates/date-utils/escapeRegexLiteral.ts";
import { FORMAT_TOKEN_ORDER } from "@utils/dates/date-utils/formatPatternConstants.ts";
import {
  monthLongIndex,
  monthLongRegexSource,
  monthShortIndex,
  monthShortRegexSource,
} from "@utils/dates/date-utils/monthNameRegex.ts";
import { parseFormatSegments } from "@utils/dates/date-utils/parseFormatSegments.ts";
import {
  weekdayLongRegexSource,
  weekdayShortRegexSource,
} from "@utils/dates/date-utils/weekdayNameRegex.ts";
import type { FormatToken } from "@utils/dates/date-utils/formatPatternConstants.ts";

type PatternPiece =
  | { kind: "literal"; text: string }
  | { kind: "token"; token: FormatToken };

type ParsedCapture = {
  day?: number;
  dayPeriod?: "AM" | "PM";
  hour12?: number;
  hour24?: number;
  millisecond?: number;
  minute?: number;
  month?: number;
  offsetMinutes?: number;
  second?: number;
  year?: number;
};

const FORMAT_TOKEN_SET: ReadonlySet<string> = new Set(FORMAT_TOKEN_ORDER);
const PATTERN_PIECE_REGEX = new RegExp(
  `${FORMAT_TOKEN_ORDER.join("|")}|[\\s\\S]`,
  "g",
);

const TOKEN_REGEX_SOURCES: Record<FormatToken, string | (() => string)> = {
  YYYY: "(\\d{4})",
  YY: "(\\d{2})",
  MM: "(\\d{1,2})",
  M: "(\\d{1,2})",
  DD: "(\\d{1,2})",
  D: "(\\d{1,2})",
  HH: "(\\d{1,2})",
  H: "(\\d{1,2})",
  hh: "(\\d{1,2})",
  h: "(\\d{1,2})",
  mm: "(\\d{1,2})",
  m: "(\\d{1,2})",
  ss: "(\\d{1,2})",
  s: "(\\d{1,2})",
  SSS: "(\\d{3})",
  SS: "(\\d{2})",
  S: "(\\d)",
  A: "(AM|PM)",
  a: "(am|pm|AM|PM)",
  MMM: () => {
    return `(${monthShortRegexSource()})`;
  },
  MMMM: () => {
    return `(${monthLongRegexSource()})`;
  },
  Z: "(Z|GMT|UTC|[+-]\\d{2}:?\\d{2})",
  d: "([0-6])",
  dd: "(\\d{1,2})",
  ddd: () => {
    return `(${weekdayShortRegexSource()})`;
  },
  dddd: () => {
    return `(${weekdayLongRegexSource()})`;
  },
};

function _tokenizePattern(pattern: string): PatternPiece[] {
  const matches = pattern.match(PATTERN_PIECE_REGEX) ?? [];
  return matches.map((segment): PatternPiece => {
    if (FORMAT_TOKEN_SET.has(segment)) {
      return { kind: "token", token: segment as FormatToken };
    }
    return { kind: "literal", text: segment };
  });
}

function _expandTwoDigitYear(twoDigitYear: number): number {
  return twoDigitYear >= 70 ? 1900 + twoDigitYear : 2000 + twoDigitYear;
}

function _parseOffsetToSignedMinutes(rawOffset: string): number | undefined {
  const upper = rawOffset.toUpperCase();
  if (upper === "Z" || upper === "GMT" || upper === "UTC") {
    return 0;
  }
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(rawOffset);
  if (!match) {
    return undefined;
  }
  const sign = match[1] === "-" ? -1 : 1;
  const hours = match[2] ?? "00";
  const minutes = match[3] ?? "00";
  return (
    sign * (Number.parseInt(hours, 10) * 60 + Number.parseInt(minutes, 10))
  );
}

function _applyMonthName(
  raw: string,
  out: ParsedCapture,
  lookup: (name: string) => number | undefined,
): boolean {
  const monthIndex = lookup(raw);
  if (monthIndex === undefined) {
    return false;
  }
  out.month = monthIndex;
  return true;
}

const CAPTURE_APPLIERS: Record<
  FormatToken,
  (raw: string, out: ParsedCapture) => boolean
> = {
  YYYY: (raw, out) => {
    out.year = Number.parseInt(raw, 10);
    return true;
  },
  YY: (raw, out) => {
    out.year = _expandTwoDigitYear(Number.parseInt(raw, 10));
    return true;
  },
  MM: (raw, out) => {
    out.month = Number.parseInt(raw, 10);
    return true;
  },
  M: (raw, out) => {
    out.month = Number.parseInt(raw, 10);
    return true;
  },
  MMM: (raw, out) => {
    return _applyMonthName(raw, out, monthShortIndex);
  },
  MMMM: (raw, out) => {
    return _applyMonthName(raw, out, monthLongIndex);
  },
  DD: (raw, out) => {
    out.day = Number.parseInt(raw, 10);
    return true;
  },
  D: (raw, out) => {
    out.day = Number.parseInt(raw, 10);
    return true;
  },
  HH: (raw, out) => {
    out.hour24 = Number.parseInt(raw, 10);
    return true;
  },
  H: (raw, out) => {
    out.hour24 = Number.parseInt(raw, 10);
    return true;
  },
  hh: (raw, out) => {
    out.hour12 = Number.parseInt(raw, 10);
    return true;
  },
  h: (raw, out) => {
    out.hour12 = Number.parseInt(raw, 10);
    return true;
  },
  mm: (raw, out) => {
    out.minute = Number.parseInt(raw, 10);
    return true;
  },
  m: (raw, out) => {
    out.minute = Number.parseInt(raw, 10);
    return true;
  },
  ss: (raw, out) => {
    out.second = Number.parseInt(raw, 10);
    return true;
  },
  s: (raw, out) => {
    out.second = Number.parseInt(raw, 10);
    return true;
  },
  SSS: (raw, out) => {
    out.millisecond = Number.parseInt(raw, 10);
    return true;
  },
  SS: (raw, out) => {
    out.millisecond = Number.parseInt(raw, 10) * 10;
    return true;
  },
  S: (raw, out) => {
    out.millisecond = Number.parseInt(raw, 10) * 100;
    return true;
  },
  A: (raw, out) => {
    out.dayPeriod = raw.toUpperCase() === "PM" ? "PM" : "AM";
    return true;
  },
  a: (raw, out) => {
    out.dayPeriod = raw.toUpperCase() === "PM" ? "PM" : "AM";
    return true;
  },
  Z: (raw, out) => {
    const offsetMinutes = _parseOffsetToSignedMinutes(raw);
    if (offsetMinutes === undefined) {
      return false;
    }
    out.offsetMinutes = offsetMinutes;
    return true;
  },
  d: () => {
    return true;
  },
  dd: () => {
    return true;
  },
  ddd: () => {
    return true;
  },
  dddd: () => {
    return true;
  },
};

function _applyCaptures(
  capturePieces: PatternPiece[],
  exec: RegExpExecArray,
): ParsedCapture | undefined {
  let groupIndex = 1;
  const out: ParsedCapture = {};
  const isValid = capturePieces.every((piece) => {
    if (piece.kind === "literal") {
      return true;
    }
    const raw = exec[groupIndex];
    groupIndex += 1;
    if (raw === undefined) {
      return false;
    }
    return CAPTURE_APPLIERS[piece.token](raw, out);
  });
  return isValid ? out : undefined;
}

function _toHour24(hour12: number, period: "AM" | "PM"): number {
  if (hour12 < 1 || hour12 > 12) {
    return Number.NaN;
  }
  if (period === "AM") {
    return hour12 === 12 ? 0 : hour12;
  }
  return hour12 === 12 ? 12 : hour12 + 12;
}

type GetValidatedTimePartsResult = {
  hour24: number;
  minute: number;
  second: number;
  ms: number;
};

function _getValidatedTimeParts(
  parsed: ParsedCapture,
): GetValidatedTimePartsResult | undefined {
  let hour24 = parsed.hour24;
  if (hour24 === undefined && parsed.hour12 !== undefined && parsed.dayPeriod) {
    hour24 = _toHour24(parsed.hour12, parsed.dayPeriod);
  }
  if (hour24 === undefined) {
    hour24 = 0;
  }
  const minute = parsed.minute ?? 0;
  const second = parsed.second ?? 0;
  const ms = parsed.millisecond ?? 0;
  if (
    Number.isNaN(hour24) ||
    hour24 < 0 ||
    hour24 > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59 ||
    ms < 0 ||
    ms > 999
  ) {
    return undefined;
  }
  return { hour24, minute, second, ms };
}

function _buildDateFromParsed(
  parsed: ParsedCapture,
  formatHasZ: boolean,
): Date | undefined {
  const { year, month, day } = parsed;
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return undefined;
  }
  const timeParts = _getValidatedTimeParts(parsed);
  if (!timeParts) {
    return undefined;
  }
  const { hour24, minute, second, ms } = timeParts;
  if (formatHasZ || parsed.offsetMinutes !== undefined) {
    const offset = parsed.offsetMinutes ?? 0;
    const utcMs =
      Date.UTC(year, month - 1, day, hour24, minute, second, ms) -
      offset * 60_000;
    const result = new Date(utcMs);
    return Number.isNaN(result.getTime()) ? undefined : result;
  }
  const result = new Date(year, month - 1, day, hour24, minute, second, ms);
  if (
    result.getFullYear() !== year ||
    result.getMonth() !== month - 1 ||
    result.getDate() !== day
  ) {
    return undefined;
  }
  return result;
}

function _collectPatternPieces(format: string): {
  capturePieces: PatternPiece[];
  hasZ: boolean;
  regexSource: string;
} {
  const pieces = parseFormatSegments(format).flatMap((segment) => {
    return segment.kind === "literal"
      ? [segment]
      : _tokenizePattern(segment.text);
  });
  let regexSource = "";
  const capturePieces: PatternPiece[] = [];
  let hasZ = false;
  pieces.forEach((piece) => {
    if (piece.kind === "literal") {
      regexSource += escapeRegexLiteral(piece.text);
      return;
    }
    if (piece.token === "Z") {
      hasZ = true;
    }
    const source = TOKEN_REGEX_SOURCES[piece.token];
    regexSource += typeof source === "function" ? source() : source;
    capturePieces.push(piece);
  });
  return { capturePieces, hasZ, regexSource };
}

/**
 * Parses `input` with the same token vocabulary as `formatDate`. Bracket
 * literals and `L` macros are supported.
 */
export function parseWithFormatPattern(
  input: string,
  format: string,
): Date | undefined {
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  const { capturePieces, hasZ, regexSource } = _collectPatternPieces(format);
  if (capturePieces.length === 0) {
    return undefined;
  }
  let regex: RegExp;
  try {
    regex = new RegExp(`^${regexSource}$`, "i");
  } catch {
    return undefined;
  }
  const exec = regex.exec(trimmed);
  if (!exec) {
    return undefined;
  }
  const parsed = _applyCaptures(capturePieces, exec);
  if (!parsed) {
    return undefined;
  }
  return _buildDateFromParsed(parsed, hasZ);
}
