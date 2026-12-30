import { prop, propEq } from "@avandar/utils";
import {
  type SvgPaintEnvelope,
  type SvgPaintStyleOptions,
  SvgPaintAssertions,
} from "./SvgPaintAssertions";

/** Complete style-aware envelope of one SVG `<text>` element and its lines. */
export type SvgTextElementEnvelope = {
  text: string;
  ariaLabel?: string;
  x: number;
  y: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
  fontSize: number;
  paintIndex: number;
  attributes: Record<string, string>;
  lines: SvgPaintEnvelope[];
};

function _createElementEnvelope(
  lines: readonly SvgPaintEnvelope[],
): SvgTextElementEnvelope {
  const first = lines[0];
  const left = Math.min(...lines.map(prop("left")));
  const right = Math.max(...lines.map(prop("right")));
  const top = Math.min(...lines.map(prop("top")));
  const bottom = Math.max(...lines.map(prop("bottom")));
  return {
    text: lines
      .map((line) => {
        return line.text ?? "";
      })
      .join(""),
    ariaLabel: first.ariaLabel,
    x: left,
    y: first.baselineY ?? bottom,
    left,
    right,
    top,
    bottom,
    width: right - left,
    height: bottom - top,
    fontSize: first.fontSize ?? 16,
    paintIndex: first.paintIndex,
    attributes: first.attributes,
    lines: [...lines],
  };
}

function _getTextLineEnvelopesFromMarkup(
  markup: string,
  options?: Readonly<SvgPaintStyleOptions>,
): SvgPaintEnvelope[] {
  return SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(
    markup,
    options,
  ).filter(propEq("kind", "text"));
}

function _getTextElementEnvelopesFromLines(
  lines: readonly SvgPaintEnvelope[],
): SvgTextElementEnvelope[] {
  const groups = new Map<number, SvgPaintEnvelope[]>();
  lines.forEach((line, index) => {
    const key = line.textElementId ?? -index - 1;
    const existing = groups.get(key);
    if (existing) {
      existing.push(line);
      return;
    }
    groups.set(key, [line]);
  });
  return Array.from(groups.values(), _createElementEnvelope);
}

function _getTextElementEnvelopesFromMarkup(
  markup: string,
  options?: Readonly<SvgPaintStyleOptions>,
): SvgTextElementEnvelope[] {
  return _getTextElementEnvelopesFromLines(
    _getTextLineEnvelopesFromMarkup(markup, options),
  );
}

function _getTextElementEnvelopesFromFragment(
  fragment: string,
  options?: Readonly<SvgPaintStyleOptions>,
): SvgTextElementEnvelope[] {
  const elements = fragment.match(/<text\b[^>]*>[\s\S]*?<\/text>/g);
  if (!elements?.length) {
    return [];
  }
  return _getTextElementEnvelopesFromMarkup(elements.join(""), options);
}

/**
 * Extracts style-aware line and element envelopes from Classic or curated SVG
 * text markup, including per-grapheme `<tspan>` runs and inline `style`.
 */
export const SvgTextEnvelopes = {
  /** Returns one style-aware envelope per visible `<text>` line. */
  getTextLineEnvelopesFromMarkup: _getTextLineEnvelopesFromMarkup,
  /** Unions the painted lines of each `<text>` element into one envelope. */
  getTextElementEnvelopesFromLines: _getTextElementEnvelopesFromLines,
  /** Returns one unioned style-aware envelope per visible `<text>` element. */
  getTextElementEnvelopesFromMarkup: _getTextElementEnvelopesFromMarkup,
  /** Extracts `<text>` elements from an SVG fragment and measures them. */
  getTextElementEnvelopesFromFragment: _getTextElementEnvelopesFromFragment,
};
