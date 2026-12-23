import { getTextLayoutFromLines } from "./getTextLayoutFromLines";
import { getTextRunFromSegments } from "./getTextRunFromSegments";
import { isFiniteTextBounds } from "./isFiniteTextBounds";
import type { TextParagraph } from "./getParagraphsFromText";
import type { TextSegment } from "./getSegmentsFromText";
import type {
  Result,
  TextIssue,
  TextLayoutConstraints,
  TextRun,
  TextStyle,
} from "./textMetrics.types";

/**
 * A measured unpositioned line, with mapped authored offsets for blank lines.
 */
export type WrappedTextLine = { run: TextRun; start: number; end: number };
type WrapState = {
  text: string;
  style: Readonly<TextStyle>;
  constraints: Readonly<TextLayoutConstraints>;
  lines: WrappedTextLine[];
  current: TextSegment[];
  pending: TextSegment[];
  issues: TextIssue[];
};

function _getTokens(segments: readonly TextSegment[]): TextSegment[][] {
  return segments.reduce<TextSegment[][]>((tokens, segment) => {
    const isSpace = /^[^\S\t]+$/u.test(segment.text);
    const last = tokens.at(-1);
    if (last && /^[^\S\t]+$/u.test(last[0].text) === isSpace) {
      last.push(segment);
    } else {
      tokens.push([segment]);
    }
    return tokens;
  }, []);
}

function _getRun({
  state,
  segments,
}: Readonly<{
  state: Readonly<WrapState>;
  segments: readonly TextSegment[];
}>): Result<TextRun> {
  return getTextRunFromSegments({
    text: state.text,
    style: state.style,
    segments,
  });
}

function _appendLine({
  state,
  segments,
  emptyOffset,
}: Readonly<{
  state: WrapState;
  segments: readonly TextSegment[];
  emptyOffset: number;
}>): void {
  const run = _getRun({ state, segments });
  if (run.ok) {
    state.lines.push({
      run: run.value,
      start: segments[0]?.start ?? emptyOffset,
      end: segments.at(-1)?.end ?? emptyOffset,
    });
  } else {
    state.issues.push(...run.issues);
  }
}

type OverflowGeometry = {
  invalid: boolean;
  requirements: Pick<
    TextIssue,
    "knownBounds" | "requiredWidth" | "requiredHeight" | "requiredLines"
  >;
};

function _getFiniteMaximum(values: readonly number[]): number {
  return Math.max(0, ...values.filter(Number.isFinite));
}

function _getOverflowGeometry({
  state,
  segments,
  run,
}: Readonly<{
  state: Readonly<WrapState>;
  segments: readonly TextSegment[];
  run: Readonly<TextRun>;
}>): OverflowGeometry {
  const layout = getTextLayoutFromLines({
    text: state.text,
    style: state.style,
    wrapped: [
      ...state.lines,
      { run, start: segments[0].start, end: segments.at(-1)!.end },
    ],
  });
  const isFinite =
    isFiniteTextBounds(layout.bounds) &&
    [
      layout.width,
      layout.height,
      ...layout.lines.map(({ baseline }) => {
        return baseline;
      }),
    ].every(Number.isFinite);
  return {
    invalid: !isFinite,
    requirements: {
      knownBounds: isFinite ? layout.bounds : undefined,
      requiredWidth: _getFiniteMaximum([layout.width, run.bounds.width]),
      requiredHeight: _getFiniteMaximum([
        layout.height,
        layout.lines.length * state.style.lineHeight,
        state.style.lineHeight,
      ]),
      requiredLines: layout.lines.length,
    },
  };
}

function _addOverflow({
  state,
  segments,
  run,
}: Readonly<{
  state: WrapState;
  segments: readonly TextSegment[];
  run: Readonly<TextRun>;
}>): void {
  const geometry = _getOverflowGeometry({ state, segments, run });
  state.issues.push({
    reason: "word-overflow",
    word: segments
      .map(({ text }) => {
        return text;
      })
      .join(""),
    start: segments[0]?.start,
    end: segments.at(-1)?.end,
    available: state.constraints.width,
    required: run.bounds.width,
    ...geometry.requirements,
    fontId: state.style.font.fontId,
    instanceId: state.style.font.instanceId,
  });
  if (geometry.invalid) {
    state.issues.push({ reason: "invalid-input", field: "geometry" });
  }
}

function _appendSplitSegment({
  state,
  segment,
}: Readonly<{ state: WrapState; segment: Readonly<TextSegment> }>): void {
  const candidateSegments = [...state.current, ...state.pending, segment];
  const candidate = _getRun({ state, segments: candidateSegments });
  if (!candidate.ok) {
    state.issues.push(...candidate.issues);
  } else if (candidate.value.bounds.width <= state.constraints.width) {
    state.current = candidateSegments;
    state.pending = [];
  } else {
    const single = _getRun({ state, segments: [segment] });
    if (!single.ok) {
      state.issues.push(...single.issues);
    } else if (single.value.bounds.width > state.constraints.width) {
      if (state.current.length) {
        _appendLine({
          state,
          segments: state.current,
          emptyOffset: segment.start,
        });
      }
      _addOverflow({ state, segments: [segment], run: single.value });
    } else {
      _appendLine({
        state,
        segments: state.current,
        emptyOffset: segment.start,
      });
      state.current = [segment];
      state.pending = [];
    }
  }
}

function _appendSplitToken({
  state,
  token,
}: Readonly<{ state: WrapState; token: readonly TextSegment[] }>): void {
  token.forEach((segment) => {
    if (!state.issues.length) {
      _appendSplitSegment({ state, segment });
    }
  });
}

function _appendOverflowingWord({
  state,
  token,
  run,
}: Readonly<{
  state: WrapState;
  token: readonly TextSegment[];
  run: Readonly<TextRun>;
}>): void {
  const width = run.bounds.width;
  if (width > state.constraints.width && state.constraints.breakLongWords) {
    _appendSplitToken({ state, token });
    return;
  }
  if (state.current.length) {
    _appendLine({
      state,
      segments: state.current,
      emptyOffset: token[0].start,
    });
  }
  state.current = [];
  state.pending = [];
  if (width > state.constraints.width) {
    _addOverflow({ state, segments: token, run });
  } else {
    state.current = [...token];
  }
}

function _appendWord({
  state,
  token,
}: Readonly<{ state: WrapState; token: readonly TextSegment[] }>): void {
  const candidateSegments = [...state.current, ...state.pending, ...token];
  const candidate = _getRun({ state, segments: candidateSegments });
  if (!candidate.ok) {
    state.issues.push(...candidate.issues);
    return;
  }
  if (candidate.value.bounds.width <= state.constraints.width) {
    state.current = candidateSegments;
    state.pending = [];
    return;
  }
  const standalone = _getRun({ state, segments: token });
  if (!standalone.ok) {
    state.issues.push(...standalone.issues);
  } else {
    _appendOverflowingWord({ state, token, run: standalone.value });
  }
}

function _appendFinalLine({
  state,
  emptyOffset,
}: Readonly<{ state: WrapState; emptyOffset: number }>): void {
  const finalSegments = [...state.current, ...state.pending];
  const final = _getRun({ state, segments: finalSegments });
  if (final.ok && final.value.bounds.width > state.constraints.width) {
    _addOverflow({ state, segments: finalSegments, run: final.value });
  } else {
    _appendLine({ state, segments: finalSegments, emptyOffset });
  }
}

/** Wraps complete words and opted-in whole graphemes using selected metrics. */
export function getWrappedLinesFromParagraph({
  paragraph,
  text,
  style,
  constraints,
}: Readonly<{
  paragraph: Readonly<TextParagraph>;
  text: string;
  style: Readonly<TextStyle>;
  constraints: Readonly<TextLayoutConstraints>;
}>): Result<WrappedTextLine[]> {
  const state: WrapState = {
    text,
    style,
    constraints,
    lines: [],
    current: [],
    pending: [],
    issues: [],
  };
  _getTokens(paragraph.segments).forEach((token) => {
    if (state.issues.length) {
      return;
    }
    if (/^[^\S\t]+$/u.test(token[0].text)) {
      if (!state.current.length) {
        state.current.push(...token);
      } else {
        state.pending.push(...token);
      }
    } else {
      _appendWord({ state, token });
    }
  });
  if (state.issues.length) {
    return { ok: false, issues: state.issues };
  }
  _appendFinalLine({ state, emptyOffset: paragraph.start });
  return state.issues.length
    ? { ok: false, issues: state.issues }
    : { ok: true, value: state.lines };
}
