import { Thumbnail } from "@remotion/player";
import { useContext, useMemo, type ReactNode } from "react";
import { getFontDependenciesFromHelperSource } from "../../../../showcase/fontDependencies/hostFontDependencyHelpers";
import { FontReadinessGate } from "../../../../textMetrics/loading/FontReadinessGate";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { useVideoThemeContext } from "../../../../videoTheme/videoThemeHelpers";
import { ThemeDrafts } from "../../../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import { GalleryVideoThemeContext } from "../../../GalleryVideoTheme/GalleryVideoThemeContext";
import { HELPER_CANVAS } from "../../HelperFilmIds";
import { HelperComposition } from "../../HelperPlayer/HelperComposition";
import type { HelperEntry } from "../../helperCatalog.types";
/** Remotion overrides class sizes, so thumbnails require inline fill styles. */
const THUMBNAIL_STYLE = {
  height: "100%",
  inset: 0,
  position: "absolute",
  width: "100%",
} as const;
type Props = { helper: HelperEntry; frame: number };
/**
 * Shows the live helper composition inside HelperCard using Remotion sizing.
 */
export function HelperCardThumbnail({
  helper,
  frame,
}: Readonly<Props>): ReactNode {
  const gallery = useContext(GalleryVideoThemeContext);
  const ambient = useVideoThemeContext();
  const ambientSource = ambient?.source ?? DEFAULT_VIDEO_THEME_SOURCE;
  const dependencies = useMemo(() => {
    const source = gallery
      ? ThemeDrafts.toVideoThemeSource({
          library: gallery.library,
          themeId: gallery.themeId,
          draft: gallery.validDraft,
          itemId: helper.id,
        })
      : ambientSource;
    return getFontDependenciesFromHelperSource({ source, helperId: helper.id });
  }, [gallery, ambientSource, helper.id]);
  return (
    <FontReadinessGate
      assets={dependencies.assets}
      requestKey={dependencies.filmFontSignature}
    >
      <Thumbnail
        component={HelperComposition}
        inputProps={{ helperId: helper.id }}
        frameToDisplay={frame}
        durationInFrames={helper.demo.frames}
        compositionWidth={HELPER_CANVAS.width}
        compositionHeight={HELPER_CANVAS.height}
        fps={30}
        style={THUMBNAIL_STYLE}
      />
    </FontReadinessGate>
  );
}
