/**
 * Mutable domain types describing scoped typography bindings, local font
 * assets, and delivery digests derived from resolved video themes and films.
 */

/** Rendering feature flags applied to generic measured text runs. */
export type TextRenderingFeatures = {
  kerning: boolean;
  ligatures: boolean;
  contextualAlternates: boolean;
  opticalSizing: boolean;
  synthesis: boolean;
};

/** Exact font instance digests recorded in film dependencies and delivery. */
export type FontInstanceDigest = {
  fontId: string;
  instanceId: string;
  assetSha256: string;
  metricsSha256?: string;
};

/** One local font file required to load or stage a film offline. */
export type FontAssetDependency = {
  fontId: string;
  instanceId: string;
  source: "bundled" | "curated";
  /** App-relative asset path under the producer root. */
  assetPath: string;
  /** Public URL-relative path served beneath `public/`. */
  publicPath: string;
  assetSha256: string;
  metricsSha256?: string;
  weight: number | string;
  style: "normal" | "italic";
  cssFamily: string;
  algorithmVersion: string;
};

/** Resolved typography dependency for one scoped role or painted stock slot. */
export type FontRoleBinding = {
  scopePath: string;
  overrideIds: string[];
  rolePath: string;
  slotId?: string;
  profile: "classic" | "generic";
  fontId: string;
  instanceId: string;
  weight: number;
  style: "normal" | "italic";
  figures: "normal" | "tabular";
  features?: TextRenderingFeatures;
  assetSha256?: string;
  metricsSha256?: string;
  algorithmVersion: string;
  fontAlgorithmVersion?: string;
  fallbacks?: FontInstanceDigest[];
};

/** Deterministic scoped font closure derived from a film. */
export type FontDependencies = {
  filmFontSignature: string;
  assets: FontAssetDependency[];
  bindings: FontRoleBinding[];
  instanceDigests: FontInstanceDigest[];
};
