import { prop } from "@avandar/utils";
import {
  getSegmentsFromText,
  type TextSegment,
} from "../../../textMetrics/getSegmentsFromText";
import { getTextRunFromSegments } from "../../../textMetrics/getTextRunFromSegments";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getConservativeWidthFromText } from "../../text/getConservativeWidthFromText";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./UtteranceToModelDraft.schema";

/** Fixed size shared by fragment placement and painting. */
export const SENTENCE_FONT_SIZE = 12;
const SENTENCE_X = 60;
const SENTENCE_Y = 115;
const SENTENCE_MAX_X = 900;
const SENTENCE_WIDTH = SENTENCE_MAX_X - SENTENCE_X;
const SENTENCE_LINE_STEP = 38;

const GRAPHEMES: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});

/** One placed source sentence fragment with exact UTF-16 sentence offsets. */
export type PlacedPhrasePart = {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  start: number;
  end: number;
  effectiveText?: string;
  suppressCapitalize?: boolean;
};

type PartSlice = {
  part: Input["sentenceParts"][number];
  start: number;
  end: number;
  segments: TextSegment[];
  effectiveText?: string;
  suppressCapitalize?: boolean;
};

function _getClassicPhrasePositions(
  parts: Readonly<Input["sentenceParts"]>,
): PlacedPhrasePart[] {
  let offset = 0;
  return parts.reduce<PlacedPhrasePart[]>((placed, part) => {
    const previous = placed.at(-1);
    const width = Math.max(
      12,
      getConservativeWidthFromText({
        text: part.text,
        fontSize: SENTENCE_FONT_SIZE,
      }),
    );
    const candidate = previous ? previous.x + previous.width : SENTENCE_X;
    const wraps = candidate + width > SENTENCE_MAX_X;
    const start = offset;
    offset += part.text.length;
    placed.push({
      ...part,
      width,
      x: wraps ? SENTENCE_X : candidate,
      y: (previous?.y ?? SENTENCE_Y) + (wraps ? SENTENCE_LINE_STEP : 0),
      start,
      end: offset,
    });
    return placed;
  }, []);
}

function _getCapitalizedOverride({
  partText,
  partStart,
  sliceSegments,
  textTransform,
}: Readonly<{
  partText: string;
  partStart: number;
  sliceSegments: readonly TextSegment[];
  textTransform: TextStyle["textTransform"];
}>): Pick<PartSlice, "effectiveText" | "suppressCapitalize"> {
  if (textTransform !== "capitalize") {
    return {};
  }
  const isolated = getSegmentsFromText(partText, "capitalize");
  const matchesIsolated =
    isolated.length === sliceSegments.length &&
    isolated.every((segment, index) => {
      return segment.text === sliceSegments[index]?.text;
    });
  if (matchesIsolated) {
    return {};
  }
  const byStart = new Map(
    sliceSegments.map((segment) => {
      return [segment.start - partStart, segment.text];
    }),
  );
  const effectiveText = Array.from(
    GRAPHEMES.segment(partText),
    ({ segment, index }) => {
      const target = byStart.get(index);
      return target !== undefined && target !== segment.normalize("NFC")
        ? target
        : segment;
    },
  ).join("");
  return { effectiveText, suppressCapitalize: true };
}

function _buildPartSlices({
  parts,
  fullSentence,
  style,
}: Readonly<{
  parts: Readonly<Input["sentenceParts"]>;
  fullSentence: string;
  style: Readonly<TextStyle>;
}>): PartSlice[] {
  const allSegments = getSegmentsFromText(fullSentence, style.textTransform);
  let offset = 0;
  return parts.map((part) => {
    const start = offset;
    const end = offset + part.text.length;
    offset = end;
    const segments = allSegments.filter((segment) => {
      return segment.start >= start && segment.end <= end;
    });
    const override = _getCapitalizedOverride({
      partText: part.text,
      partStart: start,
      sliceSegments: segments,
      textTransform: style.textTransform,
    });
    return { part, start, end, segments, ...override };
  });
}

function _placeLineParts({
  slices,
  run,
  y,
}: Readonly<{
  slices: readonly PartSlice[];
  run: Readonly<TextRun>;
  y: number;
}>): PlacedPhrasePart[] {
  return slices.map((slice) => {
    const graphemes = run.graphemes.filter((grapheme) => {
      return grapheme.start >= slice.start && grapheme.end <= slice.end;
    });
    const first = graphemes[0];
    const last = graphemes.at(-1);
    const x = first ? SENTENCE_X + first.x : SENTENCE_X;
    const width = first && last ? last.x + last.advance - first.x : 0;
    return {
      ...slice.part,
      x,
      y,
      width,
      start: slice.start,
      end: slice.end,
      ...(slice.suppressCapitalize
        ? {
            effectiveText: slice.effectiveText,
            suppressCapitalize: true,
          }
        : {}),
    };
  });
}

function _measureFallbackPositions(
  slices: readonly PartSlice[],
): PlacedPhrasePart[] {
  return slices.map((slice) => {
    return {
      ...slice.part,
      x: SENTENCE_X,
      y: SENTENCE_Y,
      width: 0,
      start: slice.start,
      end: slice.end,
    };
  });
}

type GenericLineState = {
  failed: boolean;
  placed: PlacedPhrasePart[];
  lineSlices: PartSlice[];
  lineRun: TextRun | undefined;
  lineY: number;
};

function _measureSlices({
  slices,
  fullSentence,
  style,
}: Readonly<{
  slices: readonly PartSlice[];
  fullSentence: string;
  style: Readonly<TextStyle>;
}>): ReturnType<typeof getTextRunFromSegments> {
  return getTextRunFromSegments({
    text: fullSentence,
    style,
    segments: slices.flatMap((entry) => {
      return entry.segments;
    }),
  });
}

function _flushLine(state: Readonly<GenericLineState>): PlacedPhrasePart[] {
  return state.lineSlices.length > 0 && state.lineRun
    ? [
        ...state.placed,
        ..._placeLineParts({
          slices: state.lineSlices,
          run: state.lineRun,
          y: state.lineY,
        }),
      ]
    : state.placed;
}

function _appendSliceToLine(
  options: Readonly<{
    state: GenericLineState;
    slice: Readonly<PartSlice>;
    fullSentence: string;
    style: Readonly<TextStyle>;
  }>,
): GenericLineState {
  const { state, slice, fullSentence, style } = options;
  if (state.failed) {
    return state;
  }
  const candidateSlices = [...state.lineSlices, slice];
  const measured = _measureSlices({
    slices: candidateSlices,
    fullSentence,
    style,
  });
  if (!measured.ok) {
    return { ...state, failed: true };
  }
  const wraps =
    state.lineSlices.length > 0 && measured.value.advance > SENTENCE_WIDTH;
  if (!wraps || !state.lineRun) {
    return { ...state, lineSlices: candidateSlices, lineRun: measured.value };
  }
  const single = _measureSlices({ slices: [slice], fullSentence, style });
  if (!single.ok) {
    return { ...state, failed: true };
  }
  return {
    failed: false,
    placed: _flushLine(state),
    lineSlices: [slice],
    lineRun: single.value,
    lineY: state.lineY + SENTENCE_LINE_STEP,
  };
}

function _getGenericPhrasePositions({
  parts,
  style,
}: Readonly<{
  parts: Readonly<Input["sentenceParts"]>;
  style: Readonly<TextStyle>;
}>): PlacedPhrasePart[] {
  const fullSentence = parts.map(prop("text")).join("");
  const slices = _buildPartSlices({ parts, fullSentence, style });
  const finalState = slices.reduce<GenericLineState>(
    (state, slice) => {
      return _appendSliceToLine({ state, slice, fullSentence, style });
    },
    {
      failed: false,
      placed: [],
      lineSlices: [],
      lineRun: undefined,
      lineY: SENTENCE_Y,
    },
  );
  if (finalState.failed) {
    return _measureFallbackPositions(slices);
  }
  return finalState.lineSlices.length > 0 && finalState.lineRun
    ? [
        ...finalState.placed,
        ..._placeLineParts({
          slices: finalState.lineSlices,
          run: finalState.lineRun,
          y: finalState.lineY,
        }),
      ]
    : finalState.placed;
}

/**
 * Places authored source fragments in order on fixed-width sentence lines.
 * Curated themes measure complete line runs via `getTextRunFromSegments`;
 * classic themes and un-themed calls retain frozen conservative widths.
 */
export function getPhrasePositionsFromSentenceParts(
  parts: Readonly<Input["sentenceParts"]>,
  theme?: Readonly<ResolvedVideoTheme>,
): PlacedPhrasePart[] {
  if (!theme) {
    return _getClassicPhrasePositions(parts);
  }
  const resolved = getTextStyleFromTypeStyle({
    role: theme.semantic.text.graphic.data,
    sizePx: SENTENCE_FONT_SIZE,
    defaultLineHeight: 1.3,
  });
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Classic places phrases at conservative widths. */
  if (!resolved.ok || resolved.value.profile === "classic") {
    return _getClassicPhrasePositions(parts);
  }
  return _getGenericPhrasePositions({ parts, style: resolved.value });
}
