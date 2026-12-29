import type { TextSegment } from "./getSegmentsFromText";
import type { Result } from "./textMetrics.types";

type Options = Readonly<{
  tokens: ReadonlyArray<readonly TextSegment[]>;
  width: number;
  measure: (segments: readonly TextSegment[]) => Result<number>;
}>;

function _trimEnd(segments: readonly TextSegment[]): TextSegment[] {
  const lastInk = segments.reduce((last, { text }, index) => {
    return /^\s+$/u.test(text) ? last : index;
  }, -1);
  return segments.slice(0, lastInk + 1);
}

function _append({
  lines,
  fragment,
  options,
}: Readonly<{
  lines: TextSegment[][];
  fragment: readonly TextSegment[];
  options: Options;
}>): Result<TextSegment[][]> {
  const candidate = [...(lines.at(-1) ?? []), ...fragment];
  const measured = options.measure(_trimEnd(candidate));
  if (!measured.ok) {
    return measured;
  }
  return {
    ok: true,
    value:
      lines.length && measured.value <= options.width
        ? [...lines.slice(0, -1), candidate]
        : [...lines, [...fragment]],
  };
}

function _appendToken({
  state,
  token,
  options,
}: Readonly<{
  state: Result<TextSegment[][]>;
  token: readonly TextSegment[];
  options: Options;
}>): Result<TextSegment[][]> {
  if (!state.ok) {
    return state;
  }
  const measured = options.measure(_trimEnd(token));
  if (!measured.ok) {
    return measured;
  }
  const fragments =
    measured.value > options.width
      ? token.map((segment) => {
          return [segment];
        })
      : [token];
  return fragments.reduce<Result<TextSegment[][]>>((lines, fragment) => {
    return lines.ok
      ? _append({ lines: lines.value, fragment, options })
      : lines;
  }, state);
}

/**
 * Preserves authored word-plus-whitespace fragments, splitting only oversized
 * tokens into whole mapped graphemes, for labels with literal spacing.
 * The caller supplies the selected metric engine, including compatibility.
 */
export function getPreservedTokenLinesFromTokens(
  options: Options,
): Result<TextSegment[][]> {
  const { tokens } = options;
  return (tokens.length ? tokens : [[]]).reduce<Result<TextSegment[][]>>(
    (lines, token) => {
      return _appendToken({ state: lines, token, options });
    },
    { ok: true, value: [] },
  );
}
