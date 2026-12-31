import { detectPii } from "@/components/privacy/privacy-helpers/detectPii/detectPii";
import { MAX_COLUMN_LABELS } from "@/lib/agent/dataAgent/columnDetails/ColumnDetails";
import { looksLikePersonName } from "@/lib/agent/dataAgent/columnLabels/isLabelListSafe/looksLikePersonName";
import {
  PRIVATE_COLUMN_TERMS,
  PRIVATE_COLUMN_WORD_STARTS,
  PRIVATE_COLUMN_WORDS,
} from "@/lib/agent/dataAgent/columnLabels/isLabelListSafe/privateColumnWords.constants";
import { makeWordsFromColumnName } from "@/lib/agent/dataAgent/makeWordsFromColumnName/makeWordsFromColumnName";
import { isPersonalColumnName } from "@/lib/agent/dataAgent/pagePrivacy/isPersonalColumnName";

/** The longest label that may be sent. */
const MAX_LABEL_LENGTH = 60;

/** The largest share of filled cells that may hold different labels. */
const MAX_DISTINCT_SHARE = 0.5;

/** Digits in a row that no category needs. */
const LONG_DIGIT_RUN_PATTERN = /\p{Nd}{6,}/u;

/** Digits and the marks people write between groups of them. */
const DIGIT_GROUPS_PATTERN = /\p{Nd}[\p{Nd}\s().+/-]*\p{Nd}/gu;

/** The fewest digits in groups that read as a phone or ID number. */
const MIN_GROUPED_DIGITS = 7;

/** A year range, a month, or a day, such as `2024-2025` or `2026-01-15`. */
const PERIOD_PATTERN =
  /^(?:(?:19|20)\d{2}\s*[-/]\s*(?:19|20)\d{2}|(?:19|20)\d{2}-\d{2}(?:-\d{2})?|\d{1,2}[-/]\d{1,2}[-/](?:19|20)\d{2})$/;

/** Withholds domain-like text without relying on a fixed suffix list. */
const WEB_ADDRESS_PATTERN =
  /https?:|www\.|[\p{L}\p{M}\p{N}_-]+\.[\p{L}\p{M}]{2,}/iu;

const CONTROL_OR_LINE_BREAK_PATTERN = /[\p{Cc}\p{Zl}\p{Zp}]/u;

const PRIVATE_TERMS = PRIVATE_COLUMN_TERMS.map((term) => {
  return makeWordsFromColumnName(term).join("");
});

function _isPrivateColumnName(columnName: string): boolean {
  const words = makeWordsFromColumnName(columnName);
  const name = words.join("");
  return (
    isPersonalColumnName(columnName) ||
    words.some((word) => {
      return (
        PRIVATE_COLUMN_WORDS.has(word) ||
        PRIVATE_COLUMN_WORD_STARTS.some((start) => {
          return word.startsWith(start);
        })
      );
    }) ||
    PRIVATE_TERMS.some((term) => {
      return name.includes(term);
    })
  );
}

function _hasIdentifyingDigits(label: string): boolean {
  const matchingLabel = label.replace(/\p{Pd}/gu, "-");
  const groups = matchingLabel.match(DIGIT_GROUPS_PATTERN) ?? [];
  return (
    LONG_DIGIT_RUN_PATTERN.test(matchingLabel) ||
    groups.some((group) => {
      const digitCount = group.match(/\p{Nd}/gu)?.length ?? 0;
      return digitCount >= MIN_GROUPED_DIGITS && !PERIOD_PATTERN.test(group);
    })
  );
}

function _isSafeLabel(label: string): boolean {
  return (
    label.length <= MAX_LABEL_LENGTH &&
    !CONTROL_OR_LINE_BREAK_PATTERN.test(label) &&
    !label.includes("@") &&
    !WEB_ADDRESS_PATTERN.test(label) &&
    !_hasIdentifyingDigits(label) &&
    !looksLikePersonName(label)
  );
}

/**
 * Whether a column's labels may be offered to a hosted model: nothing in the
 * column's name or in any label points to a person, an address, an ID
 * number, or free text, and the column holds categories, not nearly unique
 * values. One doubtful label withholds the whole list.
 *
 * It is at least as strict as `detectPii` and `isPersonalColumnName`, so a
 * list that passes never opens a second warning on its way out. A person
 * still agrees before anything is sent. Called by the `describe_columns`
 * tool each time labels are about to be sent.
 */
export function isLabelListSafe(
  options: Readonly<{
    columnName: string;
    labels: readonly string[];
    filledCount: number;
  }>,
): boolean {
  const { columnName, labels, filledCount } = options;
  const isShortCategoryList =
    labels.length > 0 &&
    labels.length <= MAX_COLUMN_LABELS &&
    labels.length <= filledCount * MAX_DISTINCT_SHARE;
  return (
    isShortCategoryList &&
    !_isPrivateColumnName(columnName) &&
    labels.every(_isSafeLabel) &&
    detectPii({ columnName, values: labels }).severity === "clean"
  );
}
