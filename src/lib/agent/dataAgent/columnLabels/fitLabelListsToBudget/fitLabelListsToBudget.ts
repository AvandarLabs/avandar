import type { ColumnLabelList } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelList";

/** Which lists fit one request, by column name. */
export type FittedLabelLists = {
  /** Lists to send whole, in the order they were given. */
  kept: readonly ColumnLabelList[];
  /** Columns whose list fits only when it is asked for on its own. */
  droppedColumnNames: readonly string[];
};

/** About how many tokens of labels one request may send. */
const MAX_LABEL_TOKENS = 1_500;

const ASCII_CHARACTERS_PER_TOKEN = 4;

/**
 * About how many tokens a list costs. English text takes about 4 characters
 * a token, and accented, Arabic, and Chinese characters up to one each.
 */
function _estimateTokens(list: ColumnLabelList): number {
  const text = JSON.stringify(list.labels);
  const asciiCount = text.match(/\p{ASCII}/gu)?.length ?? 0;
  return asciiCount / ASCII_CHARACTERS_PER_TOKEN + (text.length - asciiCount);
}

/**
 * Chooses the label lists one request may send. The longest are dropped
 * first until the rest fit, and a list is never cut, because the model may
 * choose a grouping only after it has read every label. A list too long to
 * fit even alone is in neither result. Called by the `describe_columns` tool
 * before the person is asked, so the prompt shows exactly what would be sent.
 */
export function fitLabelListsToBudget(
  lists: readonly ColumnLabelList[],
): FittedLabelLists {
  const shortestFirst = lists
    .map((list) => {
      return { list, tokens: _estimateTokens(list) };
    })
    .filter((entry) => {
      return entry.tokens <= MAX_LABEL_TOKENS;
    })
    .sort((left, right) => {
      return left.tokens - right.tokens;
    });
  const { keptNames } = shortestFirst.reduce<{
    keptNames: readonly string[];
    total: number;
  }>(
    (fitted, { list, tokens }) => {
      const total = fitted.total + tokens;
      return total <= MAX_LABEL_TOKENS
        ? { keptNames: [...fitted.keptNames, list.columnName], total }
        : { ...fitted, total };
    },
    { keptNames: [], total: 0 },
  );
  return {
    kept: lists.filter((list) => {
      return keptNames.includes(list.columnName);
    }),
    droppedColumnNames: shortestFirst.flatMap(({ list }) => {
      return keptNames.includes(list.columnName) ? [] : [list.columnName];
    }),
  };
}
