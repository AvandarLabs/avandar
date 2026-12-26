function _stripComments(raw: string): string {
  // Remove /* ... */ blocks first (greedy across newlines), then -- lines.
  const noBlock = raw.replace(/\/\*[\s\S]*?\*\//g, "");
  return noBlock.replace(/--[^\n]*/g, "");
}

const _DOLLAR_TAG_PATTERN = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/;

type SemicolonScanState = {
  statements: string[];
  current: string;
  inSingle: boolean;
  inDouble: boolean;
  dollarTag: string | undefined;
  index: number;
};

function _advanceSemicolonScan(
  options: Readonly<{ raw: string; state: SemicolonScanState }>,
): void {
  const { raw, state } = options;
  const character = raw[state.index]!;
  if (state.dollarTag !== undefined) {
    const closer = `$${state.dollarTag}$`;
    if (character === "$" && raw.startsWith(closer, state.index)) {
      state.current += closer;
      state.index += closer.length;
      state.dollarTag = undefined;
      return;
    }
    state.current += character;
    state.index += 1;
    return;
  }
  if (!state.inDouble && character === "'") {
    state.inSingle = !state.inSingle;
  } else if (!state.inSingle && character === '"') {
    state.inDouble = !state.inDouble;
  } else if (!state.inSingle && !state.inDouble && character === "$") {
    const opener = _DOLLAR_TAG_PATTERN.exec(raw.slice(state.index));
    if (opener !== null) {
      state.dollarTag = opener[1] ?? "";
      state.current += opener[0];
      state.index += opener[0].length;
      return;
    }
  } else if (character === ";" && !state.inSingle && !state.inDouble) {
    state.statements.push(state.current);
    state.current = "";
    state.index += 1;
    return;
  }
  state.current += character;
  state.index += 1;
}

function _splitOnUnquotedSemicolons(raw: string): string[] {
  // Postgres uses `$tag$ ... $tag$` (or `$$ ... $$`) for procedural-language
  // function bodies whose semicolons are not statement terminators.
  const state: SemicolonScanState = {
    statements: [],
    current: "",
    inSingle: false,
    inDouble: false,
    dollarTag: undefined,
    index: 0,
  };
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Character scan with variable-width steps */
  while (state.index < raw.length) {
    _advanceSemicolonScan({ raw, state });
  }
  if (state.current.trim().length > 0) {
    state.statements.push(state.current);
  }
  return state.statements;
}

/**
 * Splits the contents of a `.sql` file into its top-level statements, with
 * comments removed and without the trailing semicolons. Semicolons inside
 * string literals and dollar-quoted function bodies do not split.
 *
 * Use it wherever a SQL file has to be read one statement at a time, for
 * example to pick out the `create table` statements of a schema file.
 */
export function splitSqlStatements(sql: string): string[] {
  return _splitOnUnquotedSemicolons(_stripComments(sql))
    .map((statement) => {
      return statement.trim();
    })
    .filter((statement) => {
      return statement.length > 0;
    });
}
