import { makeResolvedVideoThemeFromSource } from "../makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { BUILT_IN_VIDEO_THEMES } from "../makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getExtendsChainFromThemeId } from "../mergeVideoThemeLayers/getExtendsChainFromThemeId/getExtendsChainFromThemeId";
import type {
  ResolvedVideoTheme,
  VideoThemeDocument,
  VideoThemeLibrary,
  VideoThemePatch,
  VideoThemeSource,
} from "../videoTheme.types";
/**
 * Everything a render needs to resolve a theme without reading `themes/`:
 * the theme id, the authored documents it depends on (its `extends` chain
 * without canonical bundled documents), and unsaved draft patches,
 * lowest precedence first (the theme-scope draft, then the item override
 * draft). Frozen into a `Film` and posted to the live player.
 */
export type VideoThemeSnapshot = Readonly<{
  themeId: string;
  documents: readonly VideoThemeDocument[];
  patches: readonly VideoThemePatch[];
}>;
/** The built-in default: `classic` with no drafts. */
export const CLASSIC_VIDEO_THEME_SNAPSHOT: VideoThemeSnapshot = {
  /** Theme value for theme ID. */
  themeId: "classic",
  /** Theme value for documents. */
  documents: [],
  /** Theme value for patches. */
  patches: [],
};

// Older snapshots may embed authored documents under these bundled IDs.
const PROMOTED_ATLAS_IDS = new Set([
  "avandar-daylight",
  "avandar-night",
  "folio",
  "soundings",
  "meridian",
]);

const EMBEDDED_DOCUMENTS = new WeakMap<
  VideoThemeLibrary,
  ReadonlySet<VideoThemeDocument>
>();

function _fromLibrary({
  library,
  themeId,
  patches = [],
}: Readonly<{
  library: VideoThemeLibrary;
  themeId: string;
  patches?: readonly VideoThemePatch[];
}>): VideoThemeSnapshot {
  const documents = getExtendsChainFromThemeId({
    library,
    themeId,
  }).filter((document) => {
    return (
      !BUILT_IN_VIDEO_THEMES.has(document.id) ||
      EMBEDDED_DOCUMENTS.get(library)?.has(document) === true
    );
  });
  return { themeId, documents, patches };
}

function _addPatches({
  snapshot,
  patches,
}: Readonly<{
  snapshot: VideoThemeSnapshot;
  patches: readonly VideoThemePatch[];
}>): VideoThemeSnapshot {
  if (patches.length === 0) {
    return snapshot;
  }
  return {
    themeId: snapshot.themeId,
    documents: snapshot.documents,
    patches: [...snapshot.patches, ...patches],
  };
}

const SOURCES = new WeakMap<
  VideoThemeSnapshot,
  Map<string, VideoThemeSource>
>();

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
  const acceptedDocuments = value.documents.filter((document) => {
    return (
      !BUILT_IN_VIDEO_THEMES.has(document.id) ||
      PROMOTED_ATLAS_IDS.has(document.id)
    );
  });
  const source: VideoThemeSource = {
    // Embedded documents are authored render inputs, even under a bundled id.
    library: new Map([
      ...BUILT_IN_VIDEO_THEMES,
      ...acceptedDocuments.map((document) => {
        return [document.id, document] as const;
      }),
    ]),
    themeId: value.themeId,
    scope: { overrideIds: [...overrideIds], patches: value.patches },
  };
  EMBEDDED_DOCUMENTS.set(
    source.library,
    new Set(
      acceptedDocuments.filter((document) => {
        return (
          PROMOTED_ATLAS_IDS.has(document.id) &&
          BUILT_IN_VIDEO_THEMES.get(document.id) !== document
        );
      }),
    ),
  );
  byIds.set(key, source);
  return source;
}

function _toResolvedTheme({
  snapshot,
  overrideIds,
}: Readonly<{
  snapshot: VideoThemeSnapshot | undefined;
  overrideIds: readonly string[];
}>): ResolvedVideoTheme {
  return makeResolvedVideoThemeFromSource(
    _toSource({
      snapshot,
      overrideIds,
    }),
  );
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
   * theme with that item's overrides and the snapshot's drafts. An undefined
   * snapshot resolves `classic`.
   */
  toSource: _toSource,
  /**
   * The resolved theme of one item rendered from a snapshot. An undefined
   * snapshot resolves `classic`.
   */
  toResolvedTheme: _toResolvedTheme,
};
