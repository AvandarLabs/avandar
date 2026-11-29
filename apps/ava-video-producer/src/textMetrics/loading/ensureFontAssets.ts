import {
  getDocumentFontCache,
  makeFontAssetCacheKey,
} from "./fontCacheHelpers";
import type { FontAssetDependency } from "../../videoTheme/typographyDependencies.types";
import type {
  DocumentFontHost,
  EnsureFontAssetsOptions,
  FontFaceFactory,
  FontFaceLike,
  FontFetchLike,
  FontReadinessErrorCode,
} from "./fontReadiness.types";

class FontReadinessError extends Error {
  readonly code: FontReadinessErrorCode;
  readonly fontId: string;
  readonly instanceId: string;

  constructor(options: Readonly<FontReadinessErrorOptions>) {
    super(options.message);
    this.name = "FontReadinessError";
    this.code = options.code;
    this.fontId = options.fontId;
    this.instanceId = options.instanceId;
  }
}

type FontReadinessErrorOptions = {
  code: FontReadinessErrorCode;
  fontId: string;
  instanceId: string;
  message: string;
};

type RegisterVerifiedFaceOptions<TFace extends FontFaceLike> = {
  document: DocumentFontHost<TFace>;
  asset: Readonly<FontAssetDependency>;
  bytes: ArrayBuffer;
  createFontFace: FontFaceFactory<TFace>;
};

type AssetLoadContext<TFace extends FontFaceLike> = {
  document: DocumentFontHost<TFace>;
  asset: Readonly<FontAssetDependency>;
  fetchImpl: FontFetchLike;
  createFontFace: FontFaceFactory<TFace>;
  digestSha256: (bytes: ArrayBuffer) => Promise<string>;
};

type LoadAndVerifyAssetOptions<TFace extends FontFaceLike> =
  AssetLoadContext<TFace> & { url: string };

type EnsureSingleAssetOptions<TFace extends FontFaceLike> =
  AssetLoadContext<TFace> & {
    urlForAsset: EnsureFontAssetsOptions<TFace>["urlForAsset"];
  };

function _makeFontReadinessError(
  options: Readonly<FontReadinessErrorOptions>,
): FontReadinessError {
  return new FontReadinessError(options);
}

function _normalizeCssFamily(family: string | undefined): string {
  return (family ?? "").trim().replace(/^['"]|['"]$/g, "");
}

function _listDocumentFaces<TFace extends FontFaceLike>(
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
  return Array.from(iterable);
}

function _findExistingCssFace<TFace extends FontFaceLike>(
  options: Readonly<{
    document: DocumentFontHost<TFace>;
    asset: Readonly<FontAssetDependency>;
  }>,
): FontFaceLike | undefined {
  const { document: documentHost, asset } = options;
  if (asset.source !== "bundled") {
    return undefined;
  }
  const targetFamily = _normalizeCssFamily(asset.cssFamily);
  const targetWeight = String(asset.weight).trim();
  return _listDocumentFaces(documentHost).find((face) => {
    return (
      _normalizeCssFamily(face.family) === targetFamily &&
      (face.weight ?? "normal").trim() === targetWeight &&
      (face.style ?? "normal").trim() === asset.style
    );
  });
}

async function _digestSha256Hex(bytes: ArrayBuffer): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Web Crypto subtle.digest is unavailable");
  }
  const digestBuffer = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digestBuffer), (byte) => {
    return byte.toString(16).padStart(2, "0");
  }).join("");
}

function _defaultFontFaceFactory(
  options: Readonly<{
    family: string;
    bytes: ArrayBuffer;
    descriptors: Readonly<{ weight: string; style: string }>;
  }>,
): FontFace {
  return new globalThis.FontFace(
    options.family,
    options.bytes,
    options.descriptors,
  );
}

async function _fetchAssetBytes(
  options: Readonly<{
    asset: Readonly<FontAssetDependency>;
    url: string;
    fetchImpl: FontFetchLike;
  }>,
): Promise<ArrayBuffer> {
  const { asset, url, fetchImpl } = options;
  const response = await fetchImpl(url).catch((error: unknown) => {
    throw _makeFontReadinessError({
      code: "fetch-failed",
      fontId: asset.fontId,
      instanceId: asset.instanceId,
      message: `Failed to fetch font ${asset.fontId}/${asset.instanceId} at ${url}: ${error instanceof Error ? error.message : String(error)}`,
    });
  });
  if (!response.ok) {
    throw _makeFontReadinessError({
      code: "fetch-failed",
      fontId: asset.fontId,
      instanceId: asset.instanceId,
      message: `Failed to fetch font ${asset.fontId}/${asset.instanceId} at ${url}: HTTP ${response.status}`,
    });
  }
  return response.arrayBuffer();
}

async function _registerVerifiedFace<TFace extends FontFaceLike>(
  options: Readonly<RegisterVerifiedFaceOptions<TFace>>,
): Promise<void> {
  const { document: documentHost, asset, bytes, createFontFace } = options;
  const face = createFontFace({
    family: asset.cssFamily,
    bytes,
    descriptors: { weight: String(asset.weight), style: asset.style },
  });
  try {
    await face.load();
    documentHost.fonts.add(face);
  } catch (error) {
    throw _makeFontReadinessError({
      code: "face-load-failed",
      fontId: asset.fontId,
      instanceId: asset.instanceId,
      message: `Failed to load FontFace ${asset.fontId}/${asset.instanceId} (${asset.cssFamily}): ${error instanceof Error ? error.message : String(error)}`,
    });
  }
}

async function _loadExistingCssFace(
  options: Readonly<{
    face: FontFaceLike;
    asset: Readonly<FontAssetDependency>;
  }>,
): Promise<void> {
  const { face, asset } = options;
  try {
    await face.load();
  } catch (error) {
    throw _makeFontReadinessError({
      code: "face-load-failed",
      fontId: asset.fontId,
      instanceId: asset.instanceId,
      message: `Failed to load CSS FontFace ${asset.fontId}/${asset.instanceId} (${asset.cssFamily}): ${error instanceof Error ? error.message : String(error)}`,
    });
  }
}

async function _loadAndVerifyAsset<TFace extends FontFaceLike>(
  options: Readonly<LoadAndVerifyAssetOptions<TFace>>,
): Promise<void> {
  const { document: documentHost, asset, url, fetchImpl } = options;
  const { createFontFace, digestSha256 } = options;
  const existingCssFace = _findExistingCssFace({
    document: documentHost,
    asset,
  });
  if (existingCssFace) {
    await _loadExistingCssFace({ face: existingCssFace, asset });
    return;
  }
  const bytes = await _fetchAssetBytes({ asset, url, fetchImpl });
  const actualSha256 = (await digestSha256(bytes)).toLowerCase();
  const expectedSha256 = asset.assetSha256.toLowerCase();
  if (actualSha256 !== expectedSha256) {
    throw _makeFontReadinessError({
      code: "digest-mismatch",
      fontId: asset.fontId,
      instanceId: asset.instanceId,
      message: `SHA-256 digest mismatch for ${asset.fontId}/${asset.instanceId} (${asset.publicPath}): expected ${expectedSha256}, got ${actualSha256}`,
    });
  }
  await _registerVerifiedFace({
    document: documentHost,
    asset,
    bytes,
    createFontFace,
  });
}

function _ensureSingleAsset<TFace extends FontFaceLike>(
  options: Readonly<EnsureSingleAssetOptions<TFace>>,
): Promise<void> {
  const cache = getDocumentFontCache(options.document);
  const key = makeFontAssetCacheKey(options.asset);
  const cached = cache.inFlight.get(key);
  if (cached) {
    return cached;
  }
  const work = _loadAndVerifyAsset({
    ...options,
    url: options.urlForAsset(options.asset),
  }).then(
    () => {
      cache.loadedKeys.add(key);
    },
    (error: unknown) => {
      if (cache.inFlight.get(key) === work) {
        cache.inFlight.delete(key);
      }
      throw error;
    },
  );
  cache.inFlight.set(key, work);
  return work;
}

/**
 * Fetches local font bytes, verifies each asset's SHA-256 digest, instantiates
 * `FontFace` with exact weight/style descriptors, awaits loading, and adds the
 * loaded face once per document and instance digest.
 *
 * Evicts rejected entries on failure so retries work. Use it across Remotion
 * entries, live players, helper players, and gallery thumbnails.
 */
export async function ensureFontAssets<TFace extends FontFaceLike = FontFace>(
  options: Readonly<EnsureFontAssetsOptions<TFace>>,
): Promise<void> {
  if (options.assets.length === 0) {
    return;
  }
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const createFontFace = (options.createFontFace ??
    _defaultFontFaceFactory) as FontFaceFactory<TFace>;
  const digestSha256 = options.digestSha256 ?? _digestSha256Hex;
  const uniqueByKey = new Map<string, FontAssetDependency>();
  options.assets.forEach((asset) => {
    uniqueByKey.set(makeFontAssetCacheKey(asset), asset);
  });
  await Promise.all(
    [...uniqueByKey.values()].map((asset) => {
      return _ensureSingleAsset({
        document: options.document,
        asset,
        urlForAsset: options.urlForAsset,
        fetchImpl,
        createFontFace,
        digestSha256,
      });
    }),
  );
}
