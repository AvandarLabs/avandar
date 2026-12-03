/**
 * Mutable domain types for verified local font loading, per-document
 * deduplication, and host font-readiness gating across Remotion and browsers.
 */
import type { FontAssetDependency } from "../../videoTheme/typographyDependencies.types";

/** Minimal `FontFace` surface required for loading and CSS matching. */
export type FontFaceLike = {
  family?: string;
  weight?: string;
  style?: string;
  status?: string;
  load: () => Promise<FontFaceLike>;
};

/** Factory creating a `FontFace` from verified local bytes and descriptors. */
export type FontFaceFactory<TFace extends FontFaceLike = FontFace> = (
  options: Readonly<{
    family: string;
    bytes: ArrayBuffer;
    descriptors: Readonly<{ weight: string; style: string }>;
  }>,
) => TFace;

/** Minimal `Document.fonts` surface required for registration and readiness. */
export type FontFaceSetLike<TFace extends FontFaceLike = FontFace> = {
  add: (face: TFace) => unknown;
  ready?: Promise<unknown>;
  [Symbol.iterator]?: () => Iterator<FontFaceLike>;
};

/** Minimal document host exposing a `fonts` collection. */
export type DocumentFontHost<TFace extends FontFaceLike = FontFace> = {
  fonts: FontFaceSetLike<TFace>;
};

/** Minimal HTTP response surface needed to fetch local font bytes. */
export type FontFetchResponseLike = {
  ok: boolean;
  status: number;
  statusText?: string;
  arrayBuffer: () => Promise<ArrayBuffer>;
};

/** Minimal fetch function signature for local font byte loading. */
export type FontFetchLike = (url: string) => Promise<FontFetchResponseLike>;

/** Named failure codes surfaced by verified local font loading. */
export type FontReadinessErrorCode =
  | "fetch-failed"
  | "digest-mismatch"
  | "face-load-failed"
  | "invalid-asset";

/** Inputs for `ensureFontAssets` to fetch, verify, and register font bytes. */
export type EnsureFontAssetsOptions<TFace extends FontFaceLike = FontFace> = {
  document: DocumentFontHost<TFace>;
  assets: readonly FontAssetDependency[];
  urlForAsset: (asset: Readonly<FontAssetDependency>) => string;
  fetchImpl?: FontFetchLike;
  createFontFace?: FontFaceFactory<TFace>;
  digestSha256?: (bytes: ArrayBuffer) => Promise<string>;
};

/** Monotonic request-generation tracker that drops superseded completions. */
export type FontLoadSequence = {
  begin: () => number;
  isCurrent: (token: number) => boolean;
  cancel: () => void;
};

/** Render host mode governing how font readiness gates first paint. */
export type FontHostMode = "remotion" | "browser";

/** Explicit host configuration installed by each render entry root. */
export type FontHostConfig = {
  mode: FontHostMode;
  urlForAsset: (asset: Readonly<FontAssetDependency>) => string;
  loadBundledLegacyFonts: boolean;
  waitForProductFonts?: boolean;
};

/** Observable readiness state returned to browser players and thumbnails. */
export type FontReadinessState =
  | { status: "ready" }
  | { status: "loading" }
  | { status: "error"; message: string };
