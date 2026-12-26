import { SvgTextEnvelopes } from "../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";

/** Data for getTextEnvelopesFromMarkup. */
type GetTextEnvelopesFromMarkupResult = {
  x: number;
  y: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  label: string | undefined;
};

/**
 * Test-only envelopes from actual emitted text and tspan coordinates. Callers
 * use untransformed hold markup and select their visible paragraphs.
 */
export function getTextEnvelopesFromMarkup(
  markup: string,
): GetTextEnvelopesFromMarkupResult[] {
  return SvgTextEnvelopes.getTextElementEnvelopesFromMarkup(markup).map(
    (envelope) => {
      return {
        x: envelope.x,
        y: envelope.y,
        left: envelope.left,
        right: envelope.right,
        top: envelope.top,
        bottom: envelope.bottom,
        label: envelope.ariaLabel,
      };
    },
  );
}
