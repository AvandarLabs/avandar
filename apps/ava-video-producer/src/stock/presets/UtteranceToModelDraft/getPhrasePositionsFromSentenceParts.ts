import { prop } from "@avandar/utils";
import {
  getSegmentsFromText,
  type TextSegment,
} from "../../../textMetrics/getSegmentsFromText";
import { getTextRunFromSegments } from "../../../textMetrics/getTextRunFromSegments";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getConservativeWidthFromText } from "../../text/getConservativeWidthFromText";
import {
  SENTENCE_FONT_SIZE,
  SENTENCE_LINE_STEP,
  SENTENCE_MAX_X,
  SENTENCE_WIDTH,
  SENTENCE_X,
  SENTENCE_Y,
} from "./UtteranceDraftTextGeometry";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./UtteranceToModelDraft.schema";

export { SENTENCE_FONT_SIZE };

/** One placed source sentence fragment with exact UTF-16 sentence offsets. */
export type PlacedPhrasePart = {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  start: number;
  end: number;
};

type PartSlice = {
  part: Input["sentenceParts"][number];
  start: number;
  end: number;
  segments: TextSegment[];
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

function _buildPartSlices(
  parts: Readonly<Input["sentenceParts"]>,
  fullSentence: string,
  style: Readonly<TextStyle>,
): PartSlice[] {
  const allSegments = getSegmentsFromText(fullSentence, style.textTransform);
  let offset = 0;
  return parts.map((part) => {
    const start = offset;
    const end = offset + part.text.length;
    offset = end;
    const segments = allSegments.filter((segment) => {
      return segment.start >= start && segment.end <= end;
    });
    return { part, start, end, segments };
  });
}

function _placeLineParts(
  slices: readonly PartSlice[],
  run: Readonly<TextRun>,
  y: number,
): PlacedPhrasePart[] {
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

function _appendSliceToLine(
  state: GenericLineState,
  slice: Readonly<PartSlice>,
  fullSentence: string,
  style: Readonly<TextStyle>,
): GenericLineState {
  if (state.failed) {
    return state;
  }
  const candidateSlices = [...state.lineSlices, slice];
  const candidateSegments = candidateSlices.flatMap((entry) => {
    return entry.segments;
  });
  const measured = getTextRunFromSegments({
    text: fullSentence,
    style,
    segments: candidateSegments,
  });
  if (!measured.ok) {
    return { ...state, failed: true };
  }
  const wraps =
    state.lineSlices.length > 0 && measured.value.advance > SENTENCE_WIDTH;
  if (!wraps || !state.lineRun) {
    return { ...state, lineSlices: candidateSlices, lineRun: measured.value };
  }
  const single = getTextRunFromSegments({
    text: fullSentence,
    style,
    segments: slice.segments,
  });
  if (!single.ok) {
    return { ...state, failed: true };
  }
  return {
    failed: false,
    placed: [
      ...state.placed,
      ..._placeLineParts(state.lineSlices, state.lineRun, state.lineY),
    ],
    lineSlices: [slice],
    lineRun: single.value,
    lineY: state.lineY + SENTENCE_LINE_STEP,
  };
}

function _getGenericPhrasePositions(
  parts: Readonly<Input["sentenceParts"]>,
  style: Readonly<TextStyle>,
): PlacedPhrasePart[] {
  const fullSentence = parts.map(prop("text")).join("");
  const slices = _buildPartSlices(parts, fullSentence, style);
  const finalState = slices.reduce<GenericLineState>(
    (state, slice) => {
      return _appendSliceToLine(state, slice, fullSentence, style);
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
        ..._placeLineParts(
          finalState.lineSlices,
          finalState.lineRun,
          finalState.lineY,
        ),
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
  if (!resolved.ok || resolved.value.profile === "classic") {
    return _getClassicPhrasePositions(parts);
  }
  return _getGenericPhrasePositions(parts, resolved.value);
}
