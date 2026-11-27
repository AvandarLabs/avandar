import { makeResolvedVideoThemeFromSource } from "../makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  BUILT_IN_VIDEO_THEMES,
  makeVideoThemeLibraryFromDocuments,
} from "../makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getExtendsChainFromThemeId } from "../mergeVideoThemeLayers/getExtendsChainFromThemeId/getExtendsChainFromThemeId";
import { VideoThemeError } from "../VideoThemeError";
import type {
  ResolvedVideoTheme,
  VideoThemeDocument,
  VideoThemeLibrary,
  VideoThemePatch,
  VideoThemeSource,
} from "../videoTheme.types";
/**
 * Everything a render needs to resolve a theme without reading `themes/`:
 * the theme id, the custom documents it depends on (its `extends` chain
 * without built-ins, which every bundle carries), and unsaved draft patches,
 * lowest precedence first (the theme-scope draft, then the item override
 * draft). Frozen into a `Film` and posted to the live player.
 */
export type VideoThemeSnapshot = Readonly<{
  themeId: string;
  documents: readonly VideoThemeDocument[];
  patches: readonly VideoThemePatch[];
  /**
   * Optional typography dependency signature carried by new requests to catch
   * stale font assets or metrics on replay. Older snapshots omit this field.
   */
  expectedTypographySignature?: string;
}>;
/** The built-in default: `classic` with no drafts. */
export const CLASSIC_VIDEO_THEME_SNAPSHOT: VideoThemeSnapshot = {
  themeId: "classic",
  documents: [],
  patches: [],
};
/**
 * Throws a reload diagnostic when a request specifies an expected typography
 * or film font signature that no longer matches the current resolved assets.
 */
function _assertExpectedSignature({
  expected,
  actual,
  path = "typographySignature",
}: Readonly<{
  expected: string | undefined;
  actual: string;
  path?: string;
}>): void {
  if (expected !== undefined && expected !== actual) {
    throw new VideoThemeError([
      {
        path,
        message: `Stale typography signature (${expected} !== ${actual}). Reload the theme or preview so font assets and metrics match before rendering.`,
      },
    ]);
  }
}
/**
 * A snapshot of one theme from a library, for example the themes read from
 * `themes/` on the showcase server, with optional draft patches.
 */
function _fromLibrary({
  library,
  themeId,
  patches = [],
  expectedTypographySignature,
}: Readonly<{
  library: VideoThemeLibrary;
  themeId: string;
  patches?: readonly VideoThemePatch[];
  expectedTypographySignature?: string;
}>): VideoThemeSnapshot {
  const documents = getExtendsChainFromThemeId({
    library,
    themeId,
  }).filter((document) => {
    return !BUILT_IN_VIDEO_THEMES.has(document.id);
  });
  return {
    themeId,
    documents,
    patches,
    ...(expectedTypographySignature === undefined
      ? {}
      : { expectedTypographySignature }),
  };
}
/** A snapshot with more draft patches applied after its own. */
function _addPatches({
  snapshot,
  patches,
}: Readonly<{
  snapshot: VideoThemeSnapshot;
  patches: readonly VideoThemePatch[];
}>): VideoThemeSnapshot {
  return patches.length === 0
    ? snapshot
    : { ...snapshot, patches: [...snapshot.patches, ...patches] };
}
const SOURCES = new WeakMap<
  VideoThemeSnapshot,
  Map<string, VideoThemeSource>
>();
/**
 * The theme source for one item rendered from a snapshot: the snapshot's
 * theme with that item's overrides and the snapshot's drafts. Returns the
 * same object for the same snapshot and ids. An undefined snapshot is
 * `classic`, so films saved before themes existed still render.
 */
function _toSource({
  snapshot,
  overrideIds,
}: Readonly<{
  snapshot: VideoThemeSnapshot | undefined;
  overrideIds: readonly string[];
}>): VideoThemeSource {
  const value = snapshot ?? CLASSIC_VIDEO_THEME_SNAPSHOT;
  const key = JSON.stringify(overrideIds);
  const byIds = SOURCES.get(value) ?? new Map<string, VideoThemeSource>();
  SOURCES.set(value, byIds);
  const cached = byIds.get(key);
  if (cached) {
    return cached;
  }
  const source: VideoThemeSource = {
    library: makeVideoThemeLibraryFromDocuments(value.documents),
    themeId: value.themeId,
    scope: { overrideIds: [...overrideIds], patches: value.patches },
  };
  byIds.set(key, source);
  return source;
}
/**
 * The resolved theme of one item rendered from a snapshot. Compares any
 * expected typography signature carried by the request or snapshot, while
 * allowing older snapshots without that field and undefined snapshots.
 */
function _toResolvedTheme({
  snapshot,
  overrideIds,
  expectedTypographySignature,
}: Readonly<{
  snapshot: VideoThemeSnapshot | undefined;
  overrideIds: readonly string[];
  expectedTypographySignature?: string;
}>): ResolvedVideoTheme {
  const resolved = makeResolvedVideoThemeFromSource(
    _toSource({
      snapshot,
      overrideIds,
    }),
  );
  _assertExpectedSignature({
    expected:
      expectedTypographySignature ?? snapshot?.expectedTypographySignature,
    actual: resolved.typographySignature,
  });
  return resolved;
}

/**
 * Captures theme documents and draft patches for portable player and export
 * settings.
 */
export const VideoThemeSnapshots = {
  /**
   * A snapshot of one theme from a library, for example the themes read from
   * `themes/` on the showcase server, with optional draft patches.
   */
  fromLibrary: _fromLibrary,
  /** A snapshot with more draft patches applied after its own. */
  addPatches: _addPatches,
  /**
   * The theme source for one item rendered from a snapshot: the snapshot's
   * theme with that item's overrides and the snapshot's drafts.
   */
  toSource: _toSource,
  /** The resolved theme of one item rendered from a snapshot. */
  toResolvedTheme: _toResolvedTheme,
  /**
   * Throws a reload diagnostic when an expected typography or film font
   * signature disagrees with the current resolved assets.
   */
  assertExpectedSignature: _assertExpectedSignature,
};
