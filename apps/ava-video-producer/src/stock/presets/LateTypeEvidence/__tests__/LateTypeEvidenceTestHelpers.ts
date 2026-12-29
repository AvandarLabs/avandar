import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getSvgAttributeMatchesFromMarkup } from "../../../../../tests/helpers/getSvgAttributeMatchesFromMarkup/getSvgAttributeMatchesFromMarkup";
import { SvgPaintAssertions } from "../../../../../tests/helpers/SvgPaintAssertions/SvgPaintAssertions";
import { LateTypeEvidence } from "../LateTypeEvidence";
import { DEFAULT_INPUT } from "../LateTypeEvidence.fixtures";
import { type Input } from "../LateTypeEvidence.schema";

/** Render available to late type evidence tests. */
function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      {},
      createElement(LateTypeEvidence, {
        frame,
        input,
        accent: "#3caeff",
        id: "packet30",
      }),
    ),
  );
}
/** Values available to late type evidence tests. */
function _values({
  markup,
  attribute,
}: {
  markup: string;
  attribute: string;
}): string[] {
  return getSvgAttributeMatchesFromMarkup({ markup, attribute }).values;
}
/** Tags available to late type evidence tests. */
function _tags({
  markup,
  attribute,
}: {
  markup: string;
  attribute: string;
}): string[] {
  // A marked group wraps the sketch-aware shape it names.
  return getSvgAttributeMatchesFromMarkup({ markup, attribute }).tags.map(
    (tag) => {
      if (!tag.startsWith("<g ")) {
        return tag;
      }
      const followingTagMatch = markup
        .slice(markup.indexOf(tag) + tag.length)
        .match(/^<[^>]+>/);
      return followingTagMatch ? `${tag}${followingTagMatch[0]}` : tag;
    },
  );
}
/** Returns visible texts. */
function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return [
    ...Object.values(input.copy),
    input.labels.column,
    input.labels.rows,
    input.labels.provisional,
    ...(frame >= 82
      ? [
          input.policy === "widen-to-text"
            ? input.labels.text
            : input.labels.review,
        ]
      : []),
  ];
}
/** Exclusions available to late type evidence tests. */
const EXCLUSIONS: string[] = [
  "id",
  "fromId",
  "toId",
  "originId",
  "policy",
  "values",
];
/** Inputs for overlaps. */
type OverlapsFirst = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};
/** Inputs for overlaps. */
type OverlapsSecond = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};
/** Overlaps available to late type evidence tests. */
function _overlaps({
  first,
  second,
}: {
  first: Readonly<OverlapsFirst>;
  second: Readonly<OverlapsSecond>;
}): boolean {
  return (
    Math.max(first.left, second.left) < Math.min(first.right, second.right) &&
    Math.max(first.top, second.top) < Math.min(first.bottom, second.bottom)
  );
}
/** The padded bounds of one painted bracket stroke segment. */
type BracketStroke = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};
/** Returns bracket strokes. */
function _getBracketStrokes(markup: string): BracketStroke[] {
  return _tags({ markup, attribute: "data-review-bracket" }).flatMap((tag) => {
    if (Number(_values({ markup: tag, attribute: "opacity" })[0] ?? 1) === 0) {
      return [];
    }
    const path = _values({ markup: tag, attribute: "d" })[0].match(
      /^M ([^ ]+) ([^ ]+) h ([^ ]+) v ([^ ]+) h ([^ ]+)$/,
    );
    assert.ok(path, "Expected bounded three-segment bracket geometry.");
    const [startX, startY, width, rise, end] = path.slice(1).map(Number),
      half =
        Number(_values({ markup: tag, attribute: "stroke-width" })[0] ?? 1) / 2;
    // Normalised so that every segment has a positive width and height.
    const x = startX,
      y = Math.min(startY, startY + rise),
      height = Math.abs(rise);
    return [
      {
        left: Math.min(x, x + width) - half,
        top: y - half,
        right: Math.max(x, x + width) + half,
        bottom: y + half,
      },
      {
        left: x + width - half,
        top: y - half,
        right: x + width + half,
        bottom: y + height + half,
      },
      {
        left: Math.min(x + width, x + width + end) - half,
        top: y + height - half,
        right: Math.max(x + width, x + width + end) + half,
        bottom: y + height + half,
      },
    ];
  });
}
/** Asserts stationary stroke shielding. */
function _assertStationaryStrokeShielding({
  markup,
  value,
}: Readonly<{ markup: string; value: string }>): void {
  const paint = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(markup),
    glyphs = paint.filter((item) => {
      return item.kind === "text" && item.ariaLabel === value;
    });
  assert.ok(glyphs.length >= 1);
  assert.ok(
    glyphs.reduce((sum, glyph) => {
      return sum + (glyph.text ?? "").length;
    }, 0) >= 16,
  );
  paint
    .filter((item) => {
      return (
        item.kind === "rect" &&
        item.attributes.stroke !== undefined &&
        item.attributes.stroke !== "none"
      );
    })
    .forEach((rectangle) => {
      const edges = _getRectangleStrokeEdges(rectangle);
      glyphs.forEach((glyph) => {
        return edges
          .filter((edge) => {
            return _overlaps({ first: edge, second: glyph });
          })
          .forEach((edge) => {
            assert.ok(
              _hasOpaqueStrokeBacking({ paint, rectangle, glyph, edge }),
              `Unshielded slot stroke through ${value}`,
            );
          });
      });
    });
}
export {
  _render,
  _values,
  _tags,
  _getVisibleTexts,
  EXCLUSIONS,
  _overlaps,
  _getBracketStrokes,
  _assertStationaryStrokeShielding,
};
export type { OverlapsFirst, OverlapsSecond };

/** Returns the four padded edges of one stationary rectangle stroke. */
function _getRectangleStrokeEdges(
  rectangle: Readonly<
    ReturnType<
      typeof SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup
    >[number]
  >,
): BracketStroke[] {
  const half = Number(rectangle.attributes["stroke-width"] ?? 1) / 2;
  return [
    {
      left: rectangle.left - half,
      top: rectangle.top - half,
      right: rectangle.right + half,
      bottom: rectangle.top + half,
    },
    {
      left: rectangle.left - half,
      top: rectangle.bottom - half,
      right: rectangle.right + half,
      bottom: rectangle.bottom + half,
    },
    {
      left: rectangle.left - half,
      top: rectangle.top - half,
      right: rectangle.left + half,
      bottom: rectangle.bottom + half,
    },
    {
      left: rectangle.right - half,
      top: rectangle.top - half,
      right: rectangle.right + half,
      bottom: rectangle.bottom + half,
    },
  ];
}

/**
 * Checks that an opaque intervening rectangle shields the stroke overlap.
 * Takes the paint order and the bounds used to verify opaque stroke backing.
 */
function _hasOpaqueStrokeBacking({
  paint,
  rectangle,
  glyph,
  edge,
}: Readonly<{
  paint: ReadonlyArray<
    ReturnType<
      typeof SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup
    >[number]
  >;
  rectangle: Readonly<
    ReturnType<
      typeof SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup
    >[number]
  >;
  glyph: Readonly<
    ReturnType<
      typeof SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup
    >[number]
  >;
  edge: Readonly<BracketStroke>;
}>): boolean {
  return paint.some((backing) => {
    return (
      backing.kind === "rect" &&
      backing.fill !== "none" &&
      backing.opacity * backing.fillOpacity === 1 &&
      backing.paintIndex > rectangle.paintIndex &&
      backing.paintIndex < glyph.paintIndex &&
      backing.left <= Math.max(edge.left, glyph.left) &&
      backing.right >= Math.min(edge.right, glyph.right) &&
      backing.top <= Math.max(edge.top, glyph.top) &&
      backing.bottom >= Math.min(edge.bottom, glyph.bottom)
    );
  });
}
