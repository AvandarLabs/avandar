import { SentinelThemeData } from "./SentinelThemeData";

function _decodeHtmlQuotes(value: string): string {
  return value
    .replaceAll("&#x27;", "'")
    .replaceAll("&#39;", "'")
    .replaceAll("&apos;", "'")
    .replaceAll("&quot;", '"');
}

function _getStyleFontFamilies(markup: string): string[] {
  return [...markup.matchAll(/\bstyle="([^"]+)"/g)].flatMap((match) => {
    const decodedStyle = _decodeHtmlQuotes(match[1] ?? "");
    return [...decodedStyle.matchAll(/font-family\s*:\s*([^;]+)/gi)].map(
      (familyMatch) => {
        return familyMatch[1] ?? "";
      },
    );
  });
}

function _findClassicFontFamiliesInMarkup(markup: string): string[] {
  const markers = SentinelThemeData.CLASSIC_FONT_FAMILY_MARKERS;
  const attributeFamilies = [...markup.matchAll(/font-family="([^"]+)"/g)].map(
    (match) => {
      return _decodeHtmlQuotes(match[1] ?? "");
    },
  );
  const familyValues = [...attributeFamilies, ..._getStyleFontFamilies(markup)];
  return [
    ...new Set(
      familyValues.flatMap((value) => {
        return markers
          .filter((marker) => {
            return value.includes(marker);
          })
          .map((marker) => {
            return `font-family ${marker}`;
          });
      }),
    ),
  ];
}

type TspanPosition = {
  x: number;
  y: number;
};

function _getSvgTspanPositionsFromMarkup(markup: string): TspanPosition[] {
  return [...markup.matchAll(/<tspan\b([^>]*)>/g)].flatMap((match) => {
    const attributes = match[1] ?? "";
    const xMatch = attributes.match(/\bx="(-?[\d.]+)"/);
    const yMatch = attributes.match(/\by="(-?[\d.]+)"/);
    if (!xMatch || !yMatch) {
      return [];
    }
    return [{ x: Number(xMatch[1]), y: Number(yMatch[1]) }];
  });
}

/** Curated-font sentinel markup inspection helpers. */
export const SentinelFontMarkup = {
  /** Classic font family markers still present in rendered markup. */
  findClassicFontFamiliesInMarkup: _findClassicFontFamiliesInMarkup,
  /** Positioned `<tspan>` `(x, y)` coordinates extracted from SVG markup. */
  getSvgTspanPositionsFromMarkup: _getSvgTspanPositionsFromMarkup,
};
