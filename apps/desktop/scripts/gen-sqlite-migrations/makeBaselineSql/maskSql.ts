/** A statement whose strings and parenthesised groups are placeholders. */
export type MaskedSql = {
  /** The SQL with each masked part written as `§<index into atoms>`. */
  text: string;

  /** The masked parts, verbatim. */
  atoms: string[];
};

// An `E'...'` string, a plain string, a parenthesis, or any one character.
const _TOKEN_PATTERN = /\be'(?:\\[\s\S]|''|[^'\\])*'|'(?:''|[^'])*'|[\s\S]/gi;

type MaskState = MaskedSql & { depth: number; group: string };

function _addAtom(
  options: Readonly<{ state: MaskState; atom: string }>,
): void {
  const { state, atom } = options;
  state.atoms.push(atom);
  state.text += ` §${state.atoms.length - 1} `;
}

function _readToken(state: MaskState, token: string): MaskState {
  if (token === "(") {
    state.depth += 1;
  }
  if (state.depth === 0) {
    if (token.length > 1) {
      _addAtom({ state, atom: token });
    } else {
      state.text += token;
    }
    return state;
  }
  state.group += token;
  if (token === ")") {
    state.depth -= 1;
    if (state.depth === 0) {
      _addAtom({ state, atom: state.group });
      state.group = "";
    }
  }
  return state;
}

/**
 * Hides every string literal and top-level parenthesised group of a
 * statement, so a pattern can match the clauses around them without reading
 * commas, keywords, or parentheses that belong inside them. Whitespace is
 * collapsed to single spaces.
 */
export function maskSql(sql: string): MaskedSql {
  const { text, atoms } = (sql.match(_TOKEN_PATTERN) ?? []).reduce(_readToken, {
    text: "",
    atoms: [],
    depth: 0,
    group: "",
  });
  return { text: text.replace(/\s+/g, " ").trim(), atoms };
}
