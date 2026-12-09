import { propEq } from "@avandar/utils";
import { DRAFT_THEME_ID } from "../../../src/videoTheme/makeDraftThemeTargetFromLibrary/makeDraftThemeTargetFromLibrary";
import { VideoFontSet } from "../../../src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet";
import {
  type VideoThemeSnapshot,
  VideoThemeSnapshots,
} from "../../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { buildFontSetDigestFromAssets } from "../buildFontSetDigestFromAssets/buildFontSetDigestFromAssets";
import type {
  DeliveryThemeMetadata,
  Film,
} from "../../../src/showcase/showcase.types";
// A built-in theme's draft renders as the unsaved theme that extends it, so
// the saved theme it started from is that theme's `extends`.
function _savedThemeId(snapshot: VideoThemeSnapshot | undefined): string {
  return snapshot?.themeId !== DRAFT_THEME_ID
    ? (snapshot?.themeId ?? "classic")
    : (snapshot.documents.find(propEq("id", DRAFT_THEME_ID))?.extends ??
        DRAFT_THEME_ID);
}
/**
 * The theme and font set an export rendered with, for its `delivery.json`:
 * the saved theme it started from, the top-level resolved hash (which matches
 * the hash the live player acknowledged for the same draft), optional
 * `themeDraft: true`, and `fontSetDigest`, one digest of every shipped font
 * file. Staging verifies the same digests against the bytes it copies.
 */
export function getDeliveryThemeFromFilm(
  film: Readonly<Film>,
): DeliveryThemeMetadata {
  const hasDraft =
    film.theme !== undefined &&
    (film.theme.themeId === DRAFT_THEME_ID || film.theme.patches.length > 0);
  const overrideIds = film.kind === "helper" ? [film.helper] : [film.id];
  const resolved = VideoThemeSnapshots.toResolvedTheme({
    snapshot: film.theme,
    overrideIds,
  });
  return {
    themeId: _savedThemeId(film.theme),
    themeHash: resolved.hash,
    ...(hasDraft ? { themeDraft: true as const } : {}),
    fontSetDigest: buildFontSetDigestFromAssets(VideoFontSet.assets),
  };
}
