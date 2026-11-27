import {
  areProductFontsReadyInDocument,
  markProductFontsReadyInDocument,
} from "./fontCacheHelpers";
import type { DocumentFontHost, FontFaceLike } from "./fontReadiness.types";

const PRODUCT_FONT_FAMILY = "Figtree Variable";

function _normalizeFamily(family: string | undefined): string {
  return (family ?? "").trim().replace(/^['"]|['"]$/g, "");
}

function _listProductFaces<TFace extends FontFaceLike>(
  documentHost: DocumentFontHost<TFace>,
): FontFaceLike[] {
  const getIterator = documentHost.fonts[Symbol.iterator];
  if (!getIterator) {
    return [];
  }
  const iterable: Iterable<FontFaceLike> = {
    [Symbol.iterator]: () => {
      return getIterator.call(documentHost.fonts);
    },
  };
  return Array.from(iterable).filter((face) => {
    return _normalizeFamily(face.family) === PRODUCT_FONT_FAMILY;
  });
}

/**
 * Awaits product component CSS font readiness (`Figtree Variable`) separately
 * from video-owned producer fonts (`Figtree` and curated generic families).
 *
 * Called by product render hosts and showcase players hosting Avandar beats.
 */
export async function waitForProductFontReadiness<
  TFace extends FontFaceLike = FontFace,
>(documentHost: DocumentFontHost<TFace>): Promise<void> {
  if (areProductFontsReadyInDocument(documentHost)) {
    return;
  }
  const productFaces = _listProductFaces(documentHost);
  await Promise.all(
    productFaces.map((face) => {
      return face.load();
    }),
  );
  if (documentHost.fonts.ready) {
    await documentHost.fonts.ready;
  }
  markProductFontsReadyInDocument(documentHost);
}
