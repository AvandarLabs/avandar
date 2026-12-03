import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { Text } from "../graphics-common/Text";
import { createTextFitCollector } from "./createTextFitCollector";
import { TextFitCollectorContext } from "./TextFitCollectorContext";
import { TextFitObstacle } from "./TextFitObstacle";
import { TextFitObstacles } from "./TextFitObstacles";
import type { ReactNode } from "react";

function _render(
  themeId: string,
  children: ReactNode,
  collector?: ReturnType<typeof createTextFitCollector>,
): string {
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

const label = (
  <Text x={100} y={100} fit={{ slotId: "label", width: 400 }}>
    Hello world
  </Text>
);
const obstacle = (
  <TextFitObstacle box={{ xMin: 100, xMax: 300, yMin: 70, yMax: 110 }} />
);

test("a shape painted after text clears the text", () => {
  const collector = createTextFitCollector({ item: "demo" });
  _render(
    "figtree-studio",
    <TextFitObstacles>
      {label}
      {obstacle}
    </TextFitObstacles>,
    collector,
  );
  assert.equal(collector.toReport("r").ok, false);
});

test("a shape painted before text does not clear the text", () => {
  const collector = createTextFitCollector({ item: "demo" });
  _render(
    "figtree-studio",
    <TextFitObstacles>
      {obstacle}
      {label}
    </TextFitObstacles>,
    collector,
  );
  assert.equal(collector.toReport("r").ok, true);
});
