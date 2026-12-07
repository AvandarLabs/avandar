import { renderToStaticMarkup } from "react-dom/server";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { TextFitCollectorContext } from "../useTextFitCollector";
import type { TextFitCollector } from "../textFit.types";
import type { ReactNode } from "react";

type RenderOptions = {
  themeId: string;
  children: ReactNode;
  collector?: TextFitCollector;
};

/** Renders SVG children under a built-in theme and an optional collector. */
export function renderUnderCollector({
  themeId,
  children,
  collector,
}: Readonly<RenderOptions>): string {
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
  });
  const source = VideoThemeSnapshots.toSource({ snapshot, overrideIds: [] });
  return renderToStaticMarkup(
    <VideoThemeProvider source={source} element="none">
      <TextFitCollectorContext.Provider value={collector}>
        <svg>{children}</svg>
      </TextFitCollectorContext.Provider>
    </VideoThemeProvider>,
  );
}
