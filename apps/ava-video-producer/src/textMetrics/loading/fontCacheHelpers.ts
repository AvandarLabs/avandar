import type { FontAssetDependency } from "../../videoTheme/typographyDependencies.types";
/**
 * Per-document font loading cache helpers shared by `ensureFontAssets`,
 * `waitForProductFontReadiness`, and `useDocumentFontReadiness`.
 */
import type { DocumentFontHost, FontFaceLike } from "./fontReadiness.types";

type DocumentFontCache = {
  inFlight: Map<string, Promise<void>>;
  loadedKeys: Set<string>;
  isProductReady: boolean;
};

const DOCUMENT_FONT_CACHES = new WeakMap<object, DocumentFontCache>();

/** Stable per-instance cache key combining descriptors and asset digest. */
export function makeFontAssetCacheKey(
  asset: Readonly<FontAssetDependency>,
): string {
  return `${asset.cssFamily}\0${String(asset.weight)}\0${asset.style}\0${asset.assetSha256.toLowerCase()}`;
}

/** Gets or initializes the per-document font cache bucket. */
export function getDocumentFontCache<TFace extends FontFaceLike>(
  documentHost: DocumentFontHost<TFace>,
): DocumentFontCache {
  const existing = DOCUMENT_FONT_CACHES.get(documentHost);
  if (existing) {
    return existing;
  }
  const created: DocumentFontCache = {
    inFlight: new Map(),
    loadedKeys: new Set(),
    isProductReady: false,
  };
  DOCUMENT_FONT_CACHES.set(documentHost, created);
  return created;
}

/** True when all required assets are already verified and loaded. */
export function areFontAssetsLoadedInDocument<TFace extends FontFaceLike>(
  options: Readonly<{
    document: DocumentFontHost<TFace>;
    assets: readonly FontAssetDependency[];
  }>,
): boolean {
  if (options.assets.length === 0) {
    return true;
  }
  const cache = DOCUMENT_FONT_CACHES.get(options.document);
  if (!cache) {
    return false;
  }
  return options.assets.every((asset) => {
    return cache.loadedKeys.has(makeFontAssetCacheKey(asset));
  });
}

/** Marks product component CSS fonts as ready for this document. */
export function markProductFontsReadyInDocument<TFace extends FontFaceLike>(
  documentHost: DocumentFontHost<TFace>,
): void {
  getDocumentFontCache(documentHost).isProductReady = true;
}

/** True when product component CSS fonts have already loaded in document. */
export function areProductFontsReadyInDocument<TFace extends FontFaceLike>(
  documentHost: DocumentFontHost<TFace>,
): boolean {
  return DOCUMENT_FONT_CACHES.get(documentHost)?.isProductReady === true;
}
