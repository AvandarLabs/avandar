import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";

/** Every text in the markup with the scale of the group it stands in. */
const TEXTS =
  /(?:<g transform="translate\([^)]*\) scale\(([^)]*)\)">)?<text[^>]*?aria-label="([^"]*)"/g;

/** The scales of all texts that say the same, in the order they are painted. */
function _getScalesFromMarkup(markup: string): Map<string, number[]> {
  const scales = new Map<string, number[]>();
  [...markup.matchAll(TEXTS)].forEach(([, scale = "1", label]) => {
    scales.set(label, [...(scales.get(label) ?? []), Number(scale)]);
  });
  return scales;
}

/**
 * The visible texts of one frame with the type size and letter spacing they
 * are seen in. The shared reader puts a scaled text's box where it is painted,
 * but gives the type size that stands in the markup.
 */
export function getDrawnTextsAtPaintedSize(markup: string): DrawnText[] {
  const scales = _getScalesFromMarkup(markup);
  return getDrawnStockPaintFromMarkup(markup).texts.map((text) => {
    const [scale = 1, ...others] = scales.get(text.label) ?? [];
    scales.set(text.label, others);
    const spacing = Number(text.attributes["letter-spacing"] ?? 0);
    return {
      ...text,
      fontSize: text.fontSize * scale,
      attributes: {
        ...text.attributes,
        "letter-spacing": String(spacing * scale),
      },
    };
  });
}
