import assert from "node:assert/strict";
import { SvgAttributes } from "../../../../tests/helpers/SvgAttributes";
import { SvgPaintAssertions } from "../../../../tests/helpers/SvgPaintAssertions/SvgPaintAssertions";
import { SvgTextEnvelopes } from "../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import { propEq } from "@avandar/utils";

type Box = { x: number; y: number; width: number; height: number };

/** Read actual booking rectangle geometry from emitted markup. */
function _getBookingBoxFromMarkup(markup: string): Box {
  return {
    x: SvgAttributes.getNumberFromMarkup({ attributes: markup, name: "x" }),
    y: SvgAttributes.getNumberFromMarkup({ attributes: markup, name: "y" }),
    width: SvgAttributes.getNumberFromMarkup({
      attributes: markup,
      name: "width",
    }),
    height: SvgAttributes.getNumberFromMarkup({
      attributes: markup,
      name: "height",
    }),
  };
}

function _overlaps({ first, second }: { first: Box; second: Box }): boolean {
  return (
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height
  );
}

type LabelledBox = { box: Box; index: number; label: string };

function _getCommitmentTextBoxes({
  markup,
  labels,
}: Readonly<{ markup: string; labels: readonly string[] }>): LabelledBox[] {
  const textElements =
    SvgTextEnvelopes.getTextElementEnvelopesFromMarkup(markup);
  return labels.map((label) => {
    const matches = textElements.filter(propEq("ariaLabel", label));
    assert.equal(matches.length, 1, `One complete label for ${label}`);
    const match = matches[0];
    return {
      box: {
        x: match.left,
        y: match.top,
        width: match.width,
        height: match.height,
      },
      index: match.paintIndex,
      label,
    };
  });
}

/**
 * Detect actual later opaque-booking paint and overlapping commitment labels.
 */
function _assertCommitmentLabelsVisible({
  markup,
  labels,
}: Readonly<{ markup: string; labels: string[] }>): void {
  const texts = _getCommitmentTextBoxes({ markup, labels });
  const bookings = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(
    markup,
  ).filter((entry) => {
    return (
      entry.kind === "rect" &&
      entry.attributes["data-booking"] !== undefined &&
      entry.fill !== "none" &&
      entry.fillOpacity > 0
    );
  });
  texts.forEach((text, index) => {
    bookings
      .filter((booking) => {
        return booking.paintIndex > text.index;
      })
      .forEach((booking) => {
        assert.ok(
          !_overlaps({
            first: text.box,
            second: {
              x: booking.left,
              y: booking.top,
              width: booking.right - booking.left,
              height: booking.bottom - booking.top,
            },
          }),
          `Opaque booking covers ${text.label}`,
        );
      });
    texts.slice(index + 1).forEach((other) => {
      return assert.ok(
        !_overlaps({ first: text.box, second: other.box }),
        `${text.label} overlaps ${other.label}`,
      );
    });
  });
}

/** Related PlannerVisibilityAssertions operations. */
export const PlannerVisibilityAssertions = {
  /** Read actual booking rectangle geometry from emitted markup. */
  getBookingBoxFromMarkup: _getBookingBoxFromMarkup,
  /**
   * Detect actual later opaque-booking paint and overlapping commitment labels.
   */
  assertCommitmentLabelsVisible: _assertCommitmentLabelsVisible,
} satisfies {
  getBookingBoxFromMarkup: typeof _getBookingBoxFromMarkup;
  assertCommitmentLabelsVisible: typeof _assertCommitmentLabelsVisible;
};
