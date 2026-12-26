import { VideoFonts } from "../../../src/videoTheme/videoFontRegistry/VideoFonts";

/**
 * Generates `@font-face` rules for legacy bundled video fonts from the shared
 * `VideoFonts` registry, served by the showcase from `public/fonts`.
 *
 * Curated generic font instances are intentionally excluded here: they are
 * loaded on demand with SHA-256 verification via `ensureFontAssets` so the
 * same CSS family alias is never registered twice by both CSS and JS.
 */
export async function makeFontFaceCssFromRegistry(): Promise<string> {
  return VideoFonts.listBundledVideoFonts()
    .map((font) => {
      return `@font-face {
  font-display: swap;
  font-family: ${font.face};
  font-style: normal;
  font-weight: ${font.weight};
  src: url("/${font.file}") format("woff2");
}
`;
    })
    .join("\n");
}
