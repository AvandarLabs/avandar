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
import { TextFitVisible } from "./TextFitVisible";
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
test("invisible shapes do not clear earlier text", () => {
  const collector = createTextFitCollector({ item: "demo" });
  _render(
    "figtree-studio",
    <>
      {label}
      <TextFitObstacles>
        <TextFitVisible isVisible={false}>{obstacle}</TextFitVisible>
      </TextFitObstacles>
    </>,
    collector,
  );
  assert.equal(collector.toReport("r").ok, true);
});
test("visible shapes clear earlier text", () => {
  const collector = createTextFitCollector({ item: "demo" });
  _render(
    "figtree-studio",
    <>
      {label}
      <TextFitObstacles>
        <TextFitVisible isVisible>{obstacle}</TextFitVisible>
      </TextFitObstacles>
    </>,
    collector,
  );
  assert.equal(collector.toReport("r").ok, false);
});

test("obstacle opt-in inside a hidden scope keeps shapes invisible", () => {
  const collector = createTextFitCollector({ item: "demo" });
  _render(
    "figtree-studio",
    <>
      {label}
      <TextFitVisible isVisible={false}>
        <TextFitObstacles>{obstacle}</TextFitObstacles>
      </TextFitVisible>
    </>,
    collector,
  );
  assert.equal(collector.toReport("r").ok, true);
});
