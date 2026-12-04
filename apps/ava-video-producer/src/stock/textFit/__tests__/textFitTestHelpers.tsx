import { renderToStaticMarkup } from "react-dom/server";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { Text } from "../../graphics-common/Text";
import { TextFitObstacle } from "../TextFitObstacle";
import { TextFitCollectorContext } from "../useTextFitCollector";
import type { TextFitCollector } from "../textFit.types";
import type { ReactElement, ReactNode } from "react";

type RenderOptions = {
  themeId: string;
  children: ReactNode;
  collector?: TextFitCollector;
};

/** Creates a hinted label at (100, 100) for text-fit obstacle tests. */
export function makeFitLabel(): ReactElement {
  return (
    <Text x={100} y={100} fit={{ slotId: "label", width: 400 }}>
      Hello world
    </Text>
  );
}

/** Creates an obstacle box overlapping the label from `makeFitLabel`. */
export function makeFitObstacle(): ReactElement {
  return (
    <TextFitObstacle box={{ xMin: 100, xMax: 300, yMin: 70, yMax: 110 }} />
  );
}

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
